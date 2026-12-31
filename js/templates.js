// Template programs retain their own interpreters and repository-relative
// imports. Loading a catalog never executes a program or reads consumer code.
import {
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  lstatSync,
  unlinkSync,
  rmdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, isAbsolute, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';
import { safePath } from './paths.js';
import { taskIndex } from './tasks.js';

const resource = (name) =>
  readFileSync(new globalThis.URL(`./templates/${name}`, import.meta.url));
const index = JSON.parse(resource('index.json'));
const workflowRoot = '.github/workflows/';
const cache = new Map();

function load(language) {
  if (typeof language !== 'string' || !Object.hasOwn(index, language)) {
    throw new Error(`Unknown template: ${language}`);
  }
  if (!cache.has(language)) {
    const bytes = gunzipSync(resource(`${language}.json.gz`), {
      maxOutputLength: 16 * 1024 * 1024,
    });
    const { sha256, count } = index[language];
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      throw new Error(`Template integrity failure: ${language}`);
    }
    const files = JSON.parse(bytes);
    if (Object.keys(files).length !== count) {
      throw new Error(`Incomplete template: ${language}`);
    }
    cache.set(language, files);
  }
  return cache.get(language);
}

export function templateFile(language, path) {
  const files = load(language);
  if (typeof path !== 'string' || !Object.hasOwn(files, path)) {
    throw new Error(`Unknown template file: ${path}`);
  }
  return files[path].text;
}

export function templateJob(language, workflow, job) {
  const { jobs } = parse(templateFile(language, `${workflowRoot}${workflow}`));
  if (typeof job !== 'string' || !Object.hasOwn(jobs, job)) {
    throw new Error(`Unknown job: ${job}`);
  }
  return jobs[job];
}

export function template(language) {
  const files = load(language);
  const workflows = {};
  for (const path of Object.keys(files)) {
    if (path.startsWith(workflowRoot)) {
      workflows[path.slice(workflowRoot.length)] = Object.keys(
        parse(files[path].text).jobs
      );
    }
  }
  return {
    language,
    ...index[language],
    tasks: taskIndex(language, files),
    workflows,
    files: Object.keys(files),
  };
}

function runtimeFile(path) {
  return /^(scripts\/|swift\/ci\/(?!changesets\/|VERSION$|hooks\/)|\.github\/(scripts|secretlint|dependency-policy)\/)/.test(
    path
  );
}

function inspect(root, path, file) {
  const target = safePath(root, path);
  const stat = lstatSync(target, { throwIfNoEntry: false });
  if (!stat) {
    return 'missing';
  }
  if (
    !stat.isFile() ||
    (file.executable && process.platform !== 'win32' && !(stat.mode & 0o111))
  ) {
    return 'different';
  }
  return readFileSync(target, 'utf8').replaceAll('\r\n', '\n') ===
    file.text.replaceAll('\r\n', '\n')
    ? 'matched'
    : 'different';
}

const checkFile = (path) =>
  /^(tests|experiments|examples\/javascript-first)\//.test(path);

// Stage extra inputs only for the tasks that need them. A customized test
// should never prevent a consumer from running an unrelated script.
function taskInput(language, task, path) {
  if (language === 'csharp' && task === 'lint-workflows') {
    return (
      path === '.github/actionlint.yaml' ||
      /\/verify-(lint-integrations|actionlint-exception)\.sh$/.test(path)
    );
  }
  if (language === 'rust' && task === 'test-scripts') {
    return checkFile(path) || path.startsWith('.github/actions/');
  }
  if (language === 'java' && task === 'test-release-recovery') {
    return path.startsWith('experiments/fixtures/');
  }
  if (language === 'js' && task === 'check-artifact-archive') {
    return path.startsWith('.github/actions/artifact-transport/');
  }
  return false;
}

export function compareTemplate(root, language, { group = 'all' } = {}) {
  return compare(root, language, group);
}

function compare(root, language, group, extra) {
  const selectors = {
    // Never seed the consumer with a template's identity or release state.
    all: () => true,
    checks: checkFile,
    scripts: (path) => runtimeFile(path) || extra?.(path),
    actions: (path) => path.startsWith('.github/actions/'),
    workflows: (path) => path.startsWith(workflowRoot),
  };
  if (typeof group !== 'string' || !Object.hasOwn(selectors, group)) {
    throw new Error(`Unknown template group: ${group}`);
  }
  return Object.entries(load(language))
    .filter(([path, file]) => !file.referenceOnly && selectors[group](path))
    .map(([path, file]) => ({ path, status: inspect(root, path, file) }));
}

// Preflight all destinations before creating any files. Only remove files we
// created ourselves and that the invoked program left intact.
function stage(root, language, group, invoke, extra) {
  const files = load(language);
  const report = compare(root, language, group, extra);
  const conflict = report.find(({ status }) => status === 'different');
  if (conflict) {
    throw new Error(`Refusing to replace customized ${conflict.path}`);
  }
  const created = [];
  const directories = new Set();
  let keep = false;
  try {
    for (const { path, status } of report) {
      if (status === 'matched') {
        continue;
      }
      const file = files[path];
      const target = safePath(root, path);
      const first = mkdirSync(dirname(target), { recursive: true });
      if (first) {
        let dir = dirname(target);
        while (dir.length >= first.length) {
          directories.add(dir);
          if (dir === first) {
            break;
          }
          dir = dirname(dir);
        }
      }
      writeFileSync(target, file.text, {
        flag: 'wx',
        mode: file.executable ? 0o755 : 0o644,
      });
      created.push(path);
    }
    if (invoke) {
      return invoke();
    }
    keep = true;
    return report;
  } finally {
    if (!keep) {
      cleanup(root, files, created, directories);
    }
  }
}

function cleanup(root, files, created, directories) {
  for (const path of created) {
    if (inspect(root, path, files[path]) === 'matched') {
      unlinkSync(safePath(root, path));
    }
  }
  for (const dir of [...directories].sort((a, b) => b.length - a.length)) {
    try {
      rmdirSync(dir);
    } catch (error) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) {
        throw error;
      }
    }
  }
}

export function installTemplate(root, language, { group = 'scripts' } = {}) {
  return stage(root, language, group);
}

export function taskCommand(language, name, args = []) {
  const tasks = taskIndex(language, load(language));
  if (typeof name !== 'string' || !Object.hasOwn(tasks, name)) {
    throw new Error(`Unknown ${language} task: ${name}`);
  }
  if (
    !Array.isArray(args) ||
    !args.every((arg) => typeof arg === 'string' && !arg.includes('\0'))
  ) {
    throw new Error('Expected task arguments as a string array');
  }
  return [...tasks[name], ...args];
}

function needsCleanCheckout(language, name) {
  if (language === 'rust') {
    return ['run-javascript-first', 'run-javascript-first-auto'].includes(name);
  }
  return (
    name === 'version-and-commit' && ['go', 'cpp', 'python'].includes(language)
  );
}

export function runTask(root, language, name, args = []) {
  const [command, ...argv] = taskCommand(language, name, args);
  if (
    command === 'node' &&
    !('main' in import.meta) &&
    templateFile(language, argv[0]).includes('import.meta.main')
  ) {
    throw new Error('This task requires a Node version with import.meta.main');
  }
  if (process.env.CI_SCRIPTS_DEBUG === '1') {
    console.error(
      `Template ${language}@${index[language].revision} task ${name}`
    );
  }
  const invoke = (inputs) => {
    const result = spawnSync(command, inputs, {
      cwd: safePath(root, '.'),
      stdio: 'inherit',
      shell: false,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    });
    if (result.error || result.signal) {
      throw result.error ?? new Error(`Task terminated by ${result.signal}`);
    }
    return result.status;
  };
  // Scans, clean checkout gates and writers using git status or git add -A
  // must not include the runner's temporary scripts.
  // The JS changeset reader also works entirely from cwd and its own
  // imports. Allow it during incremental migration of a customized template.
  const clean = needsCleanCheckout(language, name);
  if (
    clean ||
    name === 'size' ||
    name === 'check-file-size' ||
    (language === 'js' && name === 'check-changesets') ||
    (language === 'python' && name === 'bump-version')
  ) {
    return isolatedTask(root, language, argv, invoke, clean);
  }
  const extra = (path) => path === argv[0] || taskInput(language, name, path);
  return stage(root, language, 'scripts', () => invoke(argv), extra);
}

function adaptPythonWriter(temp) {
  for (const file of ['version_and_commit.py', 'bump_version.py']) {
    const path = `scripts/${file}`;
    const text = templateFile('python', path);
    const root = 'project_root = script_dir.parent';
    const helper = 'project_root / "scripts" / "bump_version.py"';
    if (
      !text.includes(root) ||
      (file === 'version_and_commit.py' && !text.includes(helper))
    ) {
      throw new Error('Review Python project discovery and version helper');
    }
    writeFileSync(
      safePath(temp, path),
      text
        .replace(root, 'project_root = Path.cwd()')
        .replace(helper, 'script_dir / "bump_version.py"')
    );
  }
}

function isolatedTask(root, language, [path, ...args], invoke, clean) {
  const temp = mkdtempSync(join(tmpdir(), 'ci-cd-task-'));
  try {
    if (clean) {
      const repo = spawnSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: root,
        encoding: 'utf8',
      });
      if (repo.status !== 0) {
        throw new Error('This task requires a Git checkout');
      }
      const offset = relative(repo.stdout.trimEnd(), safePath(temp, '.'));
      if (!isAbsolute(offset) && !offset.startsWith(`..${sep}`)) {
        throw new Error('Set TMPDIR outside the Git checkout');
      }
    }
    installTemplate(temp, language);
    const entry = safePath(temp, path);
    if (
      language === 'python' &&
      ['scripts/bump_version.py', 'scripts/version_and_commit.py'].includes(
        path
      )
    ) {
      adaptPythonWriter(temp);
    }
    if (language === 'php') {
      // The PHP template normally discovers the package by walking up from
      // scripts/src. The scanner lives outside the checkout in this mode.
      const text = templateFile(language, path);
      if (!text.includes('Project::locate()')) {
        throw new Error('Review PHP project discovery');
      }
      writeFileSync(
        entry,
        text.replace('Project::locate()', 'new Project(getcwd())')
      );
    }
    return invoke([entry, ...args]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
