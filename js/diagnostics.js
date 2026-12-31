import { existsSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { Link, formatLinks } from 'links-notation';
import { configure, read, safePath, workflowPath } from './projects.js';
import { taskCommand } from './templates.js';
import { renderWorkflow } from './migration.js';

const signals = {
  changes:
    /git diff|detect[-_ ](code[-_ ])?changes|\/scope\.py\b|ci\.py["']?\s+plan\b/i,
  size: /max-lines|file[-_ ](size|line)|line[- ]limit|check_swift\.py|ci\.py["']?\s+files\b/i,
  format:
    /\b(fmt|format|prettier|ktlint(Check)?|ruff|gofmt|spotless:check|check_swift\.py)\b/i,
  lint: /lint|clippy|checkstyle|phpstan|go vet|staticcheck|detekt/i,
  test: /(?:\b(?:npm|cargo|bun|deno|go|swift|gradle|gradlew|dotnet|composer|mvnw?|quality\.py)\s+(?:run\s+)?test\b|\b(?:pytest|ctest|phpunit|test-package\.sh)\b|node --test|\.test\.)/i,
  build: /\b(build|assemble|compile|package)\b/i,
  version: /changeset|changelog|version[- ]check|release\.py\s+release\b/i,
  release:
    /publish|create[-_ ](github[-_ ])?release|gh release|release\.py\s+release\b/i,
  secrets:
    /secretlint|gitleaks|secret[- ]scan|(?:check|scan)[-_]secrets|lint:secrets/i,
  docs: /lychee|markdownlint|check[-_](required[-_])?doc|validate-doc/i,
  containers: /docker|buildx|container:/i,
  workflows: /actionlint|zizmor|check-ci-workflows/i,
  audit: /(?<!no-)audit|dependency-review|dependabot/i,
  preflight: /preflight|whoami|swift\/ci\/release\.py\s+prepare\b/i,
  recovery: /retry|rerun|recover\.py|recheck-broken-links/i,
};
function taskEvidence(language, name, inputs = []) {
  const [, path, mode] = taskCommand(language, name, inputs);
  if (name === 'size') {
    return [path, 'file-size'];
  }
  // Only the subcommand determines the behavior of these multi-purpose tools.
  if (
    ['ci', 'quality', 'release'].includes(name) &&
    /^[a-z-]+$/.test(mode ?? '')
  ) {
    return [`${path} ${mode}`];
  }
  return [path];
}

function enabled(item) {
  return !/^(?:false|\$\{\{\s*false\s*\}\})$/i.test(String(item.if).trim());
}

function commandEvidence(line) {
  if (/^\s*(?:#|(?:echo|printf)\s)/.test(line)) {
    return [];
  }
  const cli = line.match(
    /^\s*(?:ci-cd|node\s+(?:\.\/)?bin\/ci-cd\.js)\s+(.+)$/
  );
  if (!cli) {
    return [line];
  }
  const [command, language, name, ...args] = cli[1].split(/\s+/);
  if (
    command === 'task' &&
    /^\w+$/.test(language ?? '') &&
    /^[\w/-]+$/.test(name ?? '')
  ) {
    return taskEvidence(language, name, args.slice(args.indexOf('--') + 1));
  }
  // Inspection arguments can include job names such as publish or test.
  return [];
}

function commandsOf(step, defaults, root) {
  if (!enabled(step)) {
    return [];
  }
  const inputs = step.with;
  if (
    /^link-foundation\/ci-cd@[0-9a-f]{40}$/.test(step.uses) &&
    inputs?.task &&
    !String(inputs.task).includes('${{') &&
    !String(inputs.language).includes('${{')
  ) {
    const args = String(inputs.arguments).includes('${{')
      ? []
      : JSON.parse(inputs.arguments ?? '[]');
    return taskEvidence(inputs.language, inputs.task, args);
  }
  return scriptCommands(step, defaults, root);
}

function scriptCommands(step, defaults, root) {
  const run = (step.run ?? '').split(/\r?\n/).flatMap(commandEvidence);
  const commands = [step.uses, ...run];
  if (run.some((line) => /quality\.py\s+fast\b/.test(line))) {
    const tasks = step.env?.TASKS;
    const key = /^\$\{\{\s*inputs\.([\w-]+)\s*\}\}$/.exec(tasks)?.[1];
    commands.push(key ? defaults?.[key]?.default : tasks);
  }
  if (
    root &&
    !step['working-directory'] &&
    run.some((line) => /^\s*npm test\s*$/.test(line))
  ) {
    const script = JSON.parse(read(root, 'package.json') ?? '{}').scripts?.test;
    if (typeof script === 'string') {
      commands.push(...commandEvidence(script));
    }
  }
  return commands;
}

function observedStages(root, { path, steps }) {
  let scripts;
  return Object.keys(steps).filter((stage) =>
    steps[stage].some(([command, action, name, ...args]) => {
      if (
        command !== 'npm' ||
        action !== 'run' ||
        !args.includes('--if-present')
      ) {
        return true;
      }
      const manifest = path === '.' ? 'package.json' : `${path}/package.json`;
      scripts ??= JSON.parse(read(root, manifest) ?? '{}').scripts ?? {};
      return Object.hasOwn(scripts, name) && Boolean(scripts[name]);
    })
  );
}

function scheduledCommands(projects) {
  return projects.flatMap(({ steps }) =>
    Object.entries(steps)
      .filter(([stage]) => !['preflight', 'publish', 'deploy'].includes(stage))
      .flatMap(([, commands]) =>
        commands.flatMap((argv) => {
          if (
            argv[0] === 'node' &&
            argv[2] === 'task' &&
            /[\\/]bin[\\/]ci-cd\.js$/.test(argv[1])
          ) {
            try {
              return taskEvidence(argv[3], argv[4], argv.slice(6));
            } catch {
              // A hand-written node command can name a different engine.
              return [];
            }
          }
          return [];
        })
      )
  );
}

function workflows(root, errors) {
  const dir = safePath(root, '.github/workflows');
  const results = [];
  if (!existsSync(dir)) {
    return results;
  }
  for (const name of readdirSync(dir)
    .filter((n) => /\.ya?ml$/.test(n))
    .sort()) {
    const path = `.github/workflows/${name}`;
    try {
      const text = read(root, path);
      const data = parse(text, { maxAliasCount: 50 });
      if (!data?.on || !data.jobs || !Object.keys(data.jobs).length) {
        throw new Error('Expected triggers and jobs');
      }
      const jobs = Object.values(data.jobs).filter(enabled);
      const inputs = data.on.workflow_call?.inputs;
      const commands = jobs
        .flatMap((job) => [
          job.uses,
          ...(job.steps ?? []).flatMap((step) =>
            commandsOf(
              step,
              inputs,
              job.defaults?.run?.['working-directory'] ||
                data.defaults?.run?.['working-directory']
                ? undefined
                : root
            )
          ),
        ])
        .filter(Boolean);
      results.push({ path, text, data, jobs, commands });
    } catch (error) {
      errors.push(`${path}: ${error.message}`);
    }
  }
  return results;
}

function pinnedRunner(job) {
  if (job.uses) {
    return true;
  }
  const runner = job['runs-on'];
  const labels = [runner?.labels ?? runner].flat();
  const matrix = job.strategy?.matrix;
  const pinned = (value) =>
    typeof value === 'string' &&
    Boolean(value.trim()) &&
    !/\$\{\{|-latest/i.test(value);
  return (
    labels.length > 0 &&
    labels.every((label) => {
      const key = /^\$\{\{\s*matrix\.([\w-]+)\s*\}\}$/.exec(label)?.[1];
      if (!key) {
        return pinned(label);
      }
      const values = matrix?.[key] ?? [];
      const include = matrix?.include ?? [];
      if (!Array.isArray(values) || !Array.isArray(include)) {
        return false;
      }
      const candidates = [...values];
      for (const row of include) {
        if (row && Object.hasOwn(row, key)) {
          candidates.push(row[key]);
        } else if (!values.length) {
          return false;
        }
      }
      return candidates.length > 0 && candidates.every(pinned);
    })
  );
}

function evidence(files, projects) {
  const checks = {};
  function record(key, match) {
    checks[key] = files.filter(match).map((file) => file.path);
  }
  record('synchronized', ({ path, text }) => {
    const ref = text.match(/link-foundation\/ci-cd@([a-f0-9]{40})/u)?.[1];
    return path === workflowPath && ref && text === renderWorkflow(ref);
  });
  const scheduled = scheduledCommands(projects);
  for (const [key, pattern] of Object.entries(signals)) {
    record(
      key,
      (file) =>
        file.commands.some((command) => pattern.test(command)) ||
        (checks.synchronized.includes(file.path) &&
          scheduled.some((command) => pattern.test(command)))
    );
  }
  for (const { path, data } of files) {
    if (
      !checks.changes.includes(path) &&
      Object.values(data.on).some(
        (trigger) => trigger?.paths?.length || trigger?.['paths-ignore']?.length
      )
    ) {
      checks.changes.push(path);
    }
  }
  record('pullRequest', ({ data }) =>
    [data.on]
      .flat()
      .some((on) => on === 'pull_request' || Object.hasOwn(on, 'pull_request'))
  );
  record('permissions', ({ data }) => data.permissions?.contents === 'read');
  record(
    'concurrency',
    ({ data, jobs }) => data.concurrency || jobs.some((job) => job.concurrency)
  );
  record('orderedJobs', ({ jobs }) => jobs.some((job) => job.needs));
  record(
    'runnerPins',
    ({ jobs }) => jobs.some((job) => job['runs-on']) && jobs.every(pinnedRunner)
  );
  record(
    'timeouts',
    ({ jobs }) =>
      jobs.length && jobs.every((job) => job.uses || job['timeout-minutes'] > 0)
  );
  if (checks.synchronized.length) {
    for (const name of [
      'test',
      'format',
      'lint',
      'build',
      'audit',
      'secrets',
      'docs',
    ]) {
      if (
        !checks[name].includes(workflowPath) &&
        projects.some((project) => project.stages.includes(name))
      ) {
        checks[name].push(workflowPath);
      }
    }
  }
  return checks;
}

export function diagnose(root = '.') {
  const errors = [];
  let projects = [];
  try {
    projects = configure(root).map((project) => ({
      ...project,
      stages: observedStages(root, project),
    }));
  } catch (error) {
    errors.push(error.message);
  }
  const files = workflows(root, errors);
  const checks = evidence(files, projects);
  for (const name of [
    'README.md',
    'LICENSE',
    '.husky/pre-commit',
    '.pre-commit-config.yaml',
    '.githooks/pre-commit',
    'swift/ci/hooks/pre-commit',
  ]) {
    if (existsSync(safePath(root, name))) {
      (checks[name.includes('/') || name.startsWith('.') ? 'hooks' : name] ??=
        []).push(name);
    }
  }
  for (const key of ['hooks', 'README.md', 'LICENSE']) {
    checks[key] ??= [];
  }
  const missing = Object.keys(checks).filter((key) => !checks[key].length);
  return {
    projects: projects.map(({ id, language, path, stages }) => ({
      id,
      language,
      path,
      template: `link-foundation/${language}-ai-driven-development-pipeline-template`,
      stages,
    })),
    checks,
    missing,
    errors,
  };
}

export function checklist(report) {
  return [
    ...report.projects.map(
      (p) => `${p.id} → ${p.template} [${p.stages.join(', ')}]`
    ),
    ...Object.entries(report.checks).map(([name, paths]) =>
      `[${paths.length ? 'x' : ' '}] ${name} ${paths.join(', ')}`.trim()
    ),
    ...report.errors.map((message) => `ERROR ${message}`),
  ].join('\n');
}

export function links(report) {
  const rows = report.projects.flatMap((p) => [
    [p.id, 'uses', p.template],
    ...p.stages.map((stage) => [p.id, 'configures', stage]),
  ]);
  for (const [key, paths] of Object.entries(report.checks)) {
    rows.push(
      ...(paths.length
        ? paths.map((path) => [key, 'observed-in', path])
        : [[key, 'missing']])
    );
  }
  rows.push(...report.errors.map((error) => ['error', error]));
  return formatLinks(
    rows.map(
      (row) =>
        new Link(
          null,
          row.map((value) => new Link(value))
        )
    )
  );
}
