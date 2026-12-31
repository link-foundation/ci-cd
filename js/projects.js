import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { taskCommand } from './templates.js';
import { safePath } from './paths.js';
import { profiles, stages, defaults } from './catalog.js';
import { changeScope } from './policy.js';

export { safePath };

const ignored = new Set([
  'node_modules',
  'vendor',
  'target',
  'dist',
  'build',
  'out',
  'coverage',
  'bin',
  'obj',
  'examples',
  'experiments',
  'dev',
  'fixtures',
  '__pycache__',
  'venv',
]);
export const configPath = 'ci-cd.json';
export const workflowPath = '.github/workflows/ci-cd.yml';

export function read(root, path) {
  const file = safePath(root, path);
  if (!lstatSync(file, { throwIfNoEntry: false })) {
    return undefined;
  }
  return readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
}

function detect(names) {
  return Object.entries(profiles)
    .filter(([, profile]) =>
      profile.markers.some((marker) =>
        names.some((file) =>
          marker.startsWith('.') ? file.endsWith(marker) : file === marker
        )
      )
    )
    .map(([language]) => language);
}

export function discover(root = '.') {
  if (read(root, configPath) !== undefined) {
    return configure(root).map(({ language, path }) => ({ language, path }));
  }
  return scan(root);
}

function scan(root) {
  const projects = [];
  function walk(dir, parents) {
    const entries = readdirSync(safePath(root, dir), { withFileTypes: true });
    const names = entries
      .filter((item) => item.isFile())
      .map((item) => item.name);
    const languages = detect(names);
    for (const language of languages) {
      if (!parents.has(language)) {
        projects.push({ language, path: dir });
      }
    }
    for (const item of entries) {
      if (
        item.isDirectory() &&
        !item.name.startsWith('.') &&
        !ignored.has(item.name)
      ) {
        walk(
          dir === '.' ? item.name : `${dir}/${item.name}`,
          new Set([...parents, ...languages])
        );
      }
    }
  }
  walk('.', new Set());
  return projects.sort(
    (a, b) =>
      a.path.localeCompare(b.path, 'en') ||
      a.language.localeCompare(b.language, 'en')
  );
}

function checkKeys(object, keys) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) {
    throw new Error('Expected configuration object');
  }
  for (const key of Object.keys(object)) {
    if (!keys.includes(key)) {
      throw new Error(`Unknown key: ${key}`);
    }
  }
}

function validateSteps(steps) {
  checkKeys(steps, stages);
  for (const [stage, commands] of Object.entries(steps)) {
    if (
      !Array.isArray(commands) ||
      !commands.every(
        (args) =>
          Array.isArray(args) &&
          args.length &&
          args.every((a) => typeof a === 'string' && !a.includes('\0')) &&
          args[0].trim()
      )
    ) {
      throw new Error(`Expected command arrays for ${stage}`);
    }
  }
}

function resolveTasks(language, steps) {
  for (const [stage, commands] of Object.entries(steps)) {
    steps[stage] = commands.map((argv) => {
      if (argv[0] !== '@template') {
        return argv;
      }
      const [, name, ...args] = argv;
      taskCommand(language, name, args);
      const engine = fileURLToPath(
        new globalThis.URL('../bin/ci-cd.js', import.meta.url)
      );
      return ['node', engine, 'task', language, name, '--', ...args];
    });
  }
  return steps;
}

export function configure(root = '.', config) {
  const raw = config === undefined ? read(root, configPath) : undefined;
  const settings =
    config ?? (raw === undefined ? { projects: scan(root) } : JSON.parse(raw));
  checkKeys(settings, ['projects']);
  if (!Array.isArray(settings.projects) || !settings.projects.length) {
    throw new Error('No projects found. Configure projects in ci-cd.json');
  }
  const seen = new Set();
  return settings.projects.map((project) => {
    checkKeys(project, ['path', 'language', 'steps', 'inherit']);
    const { path, language, steps = {} } = project;
    if (
      typeof language !== 'string' ||
      !Object.hasOwn(profiles, language) ||
      typeof path !== 'string'
    ) {
      throw new Error('Expected supported language and project path');
    }
    const id = `${language}:${path}`;
    if (seen.has(id)) {
      throw new Error(`Duplicate project: ${id}`);
    }
    seen.add(id);
    const names = readdirSync(safePath(root, path));
    validateSteps(steps);
    if (project.inherit !== undefined && typeof project.inherit !== 'boolean') {
      throw new Error('Expected boolean inherit');
    }
    const resolved = {
      ...(project.inherit === false ? {} : defaults(language, names)),
      ...steps,
    };
    if (!resolved.test?.length) {
      throw new Error(`Missing test for ${id}`);
    }
    return { id, language, path, steps: resolveTasks(language, resolved) };
  });
}

function owns(project, file) {
  return project.path === '.' || file.startsWith(`${project.path}/`);
}

function scope(project, projects, changed) {
  if (!changed) {
    return 2;
  }
  const code = changed.filter(
    (file) => !/^(docs\/|dev\/log\/)|\.md$/i.test(file)
  );
  const shared = code.some(
    (file) => !projects.some((p) => p.path !== '.' && owns(p, file))
  );
  return changeScope(
    Number(shared),
    Number(code.some((file) => owns(project, file))),
    changed.length - code.length
  );
}

export function plan(root = '.', options = {}) {
  const projects = configure(root, options.config);
  const targets =
    options.project === undefined
      ? projects
      : projects.filter((p) => p.id === options.project);
  if (!targets.length) {
    throw new Error('Unknown project');
  }
  return targets.flatMap((project) => {
    const level = scope(project, projects, options.changed);
    const selected =
      level === 2
        ? stages.slice(0, stages.indexOf('preflight'))
        : level === 1
          ? ['install', 'docs']
          : [];
    if (level === 1 && !project.steps.docs?.length) {
      return [];
    }
    return selected.flatMap((stage) =>
      (project.steps[stage] ?? []).map((argv) => ({
        project: project.id,
        path: project.path,
        stage,
        argv,
      }))
    );
  });
}
