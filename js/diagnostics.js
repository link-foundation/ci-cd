import { existsSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { Link, formatLinks } from 'links-notation';
import { configure, read, safePath, workflowPath } from './projects.js';
import { renderWorkflow } from './migration.js';

const signals = {
  changes: /paths(-ignore)?\s*:|git diff|detect[- ]changes/i,
  size: /max-lines|file[- ](size|line)|line[- ]limit/i,
  format: /\b(fmt|format|prettier|ktlint|ruff)\b/i,
  lint: /lint|clippy|checkstyle|phpstan|go vet/i,
  test: /(?:\b(?:npm|cargo|bun|deno|go|swift|gradle|dotnet|composer|mvn)\s+(?:run\s+)?test\b|\b(?:pytest|ctest|phpunit)\b|node --test|\.test\.)/i,
  build: /\b(build|assemble|compile|package)\b/i,
  version: /changeset|changelog|version[- ]check/i,
  release: /publish|create[- ]release|gh release/i,
  secrets: /secretlint|gitleaks|secret[- ]scan/i,
  docs: /lychee|markdownlint|check-doc|validate-doc/i,
  containers: /docker|buildx|container:/i,
  workflows: /actionlint|zizmor/i,
  audit: /(?<!no-)audit|dependency-review|dependabot/i,
  preflight: /preflight|whoami/i,
};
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
      const jobs = Object.values(data.jobs);
      const commands = jobs
        .flatMap((job) => [
          job.uses,
          ...(job.steps ?? []).flatMap((step) => [step.uses, step.run]),
        ])
        .filter(Boolean);
      results.push({ path, text, data, jobs, commands });
    } catch (error) {
      errors.push(`${path}: ${error.message}`);
    }
  }
  return results;
}

function evidence(files, projects) {
  const checks = {};
  function record(key, match) {
    checks[key] = files.filter(match).map((file) => file.path);
  }
  for (const [key, pattern] of Object.entries(signals)) {
    record(key, (file) =>
      file.commands.some((command) => pattern.test(command))
    );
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
    ({ jobs }) =>
      jobs.some((job) => job['runs-on']) &&
      jobs.every((job) => !String(job['runs-on']).includes('-latest'))
  );
  record('timeouts', ({ jobs }) =>
    jobs.every((job) => job.uses || job['timeout-minutes'] > 0)
  );
  record('recovery', (file) =>
    file.commands.some((command) => /retry|rerun/i.test(command))
  );
  record('synchronized', ({ path, text }) => {
    const ref = text.match(/link-foundation\/ci-cd@([a-f0-9]{40})/u)?.[1];
    return path === workflowPath && ref && text === renderWorkflow(ref);
  });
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
      if (projects.some((project) => project.steps[name]?.length)) {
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
    projects = configure(root);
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
  ]) {
    if (existsSync(safePath(root, name))) {
      (checks[name.startsWith('.') ? 'hooks' : name] ??= []).push(name);
    }
  }
  for (const key of ['hooks', 'README.md', 'LICENSE']) {
    checks[key] ??= [];
  }
  const missing = Object.keys(checks).filter((key) => !checks[key].length);
  return {
    projects: projects.map(({ id, language, path, steps }) => ({
      id,
      language,
      path,
      template: `link-foundation/${language}-ai-driven-development-pipeline-template`,
      stages: Object.keys(steps).filter((stage) => steps[stage].length),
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
