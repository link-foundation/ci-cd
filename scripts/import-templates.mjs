// Build the offline distribution from clean GitHub tarball trees.
// No upstream code runs during import. Compare the uncompressed digest so that
// the host zlib version cannot change the identity of a source tree.
import { readFileSync, readdirSync, lstatSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { parse } from 'yaml';
import { profiles } from '../js/catalog.js';

const evidence = 'dev/log/issues/9/pulls/10';
const pins = JSON.parse(readFileSync(`${evidence}/revisions.json`));
const directory = process.argv[2];
if (!directory) {
  throw new Error(
    'Specify the directory containing one clean template tree per language'
  );
}
const check = process.argv.includes('--check');
const digest = (content) => createHash('sha256').update(content).digest('hex');
const roots = [
  'scripts',
  'swift/ci',
  '.github',
  '.githooks',
  '.husky',
  '.pre-commit-config.yaml',
  '.changeset/config.json',
  '.secretlintrc.json',
  '.lycheeignore',
  'lychee.toml',
  'eslint-rules',
  'eslint.config.js',
  'eslint.config.mjs',
  '.prettierrc',
  '.prettierrc.json',
  '.prettierignore',
  '.jscpd.json',
  '.swift-format',
  '.clang-format',
  '.clang-tidy',
  '.ruff.toml',
  '.php-cs-fixer.dist.php',
  'phpstan.neon.dist',
  'phpunit.xml.dist',
  'Dockerfile',
  '.dockerignore',
  'Doxyfile',
  'docfx.json',
  'gcovr.cfg',
  '.config/dotnet-tools.json',
  'requirements-dev.in',
  'requirements-dev.txt',
  'rust-toolchain.toml',
  '.editorconfig',
  '.node-version',
  '.python-version',
  '.nvmrc',
  '.mvn/wrapper/maven-wrapper.properties',
  'gradle/wrapper/gradle-wrapper.properties',
  'gradle/verification-metadata.xml',
  'cmake',
  'packaging',
  'CMakePresets.json',
  'global.json',
  'jsconfig.json',
  'bunfig.toml',
];
const referenceOnly = new Set([
  // Build definitions contain additional scripts, hooks and check settings.
  // They are available for inspection only, never installed by sync.
  'package.json',
  'examples/universal-app/package.json',
  'deno.json',
  'composer.json',
  'Cargo.toml',
  'go.mod',
  'pyproject.toml',
  'Package.swift',
  'pom.xml',
  'build.gradle.kts',
  'settings.gradle.kts',
  'gradle.properties',
  'Directory.Build.props',
  'CMakeLists.txt',
  'conanfile.py',
  'vcpkg.json',
]);

// CI tests and support files outside the usual script trees. Keep the
// template's application tests and unrelated investigative work out of sync.
const checks = {
  js: ['tests', 'examples/javascript-first'],
  python: ['tests'],
  rust: ['experiments', 'examples/javascript-first', 'tests/unit/ci-cd'],
  csharp: ['experiments/issue-82', 'experiments/issue-108'],
  java: ['experiments'],
  swift: ['experiments'],
  kotlin: ['tests'],
  php: ['tests/Pipeline'],
};

function includeCheck(language, path) {
  if (path === 'tests/index.test.js' || path === 'tests/test_my_package.py') {
    return false;
  }
  if (!path.startsWith('experiments/')) {
    return true;
  }
  switch (language) {
    case 'java':
      return (
        path.endsWith('.test.mjs') || path.startsWith('experiments/fixtures/')
      );
    case 'csharp':
      return /\/(verify-(?:actionlint-exception|lint-integrations|local-package|locked-audit)\.sh|zip-fixture\.mjs)$/.test(
        path
      );
    case 'rust':
      return (
        /^experiments\/issue-\d+-.*\.(mjs|py)$/.test(path) &&
        !/-(inventory|report|zizmor-inputs)\.py$/.test(path)
      );
    default:
      return true;
  }
}

function collect(base, language) {
  const files = {};
  function walk(path) {
    const file = join(base, path);
    const stat = lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of readdirSync(file).sort()) {
        walk(`${path}/${name}`);
      }
      return;
    }
    if (!stat.isFile()) {
      throw new Error(`Unsupported source: ${file}`);
    }
    if (!includeCheck(language, path)) {
      return;
    }
    const bytes = readFileSync(file);
    const text = bytes.toString('utf8');
    if (!bytes.equals(Buffer.from(text)) || text.includes('\0')) {
      throw new Error(`Expected UTF-8: ${file}`);
    }
    files[path] = { executable: Boolean(stat.mode & 0o111), text };
    if (
      referenceOnly.has(path) ||
      path === 'swift/ci/VERSION' ||
      path.startsWith('swift/ci/changesets/')
    ) {
      files[path].referenceOnly = true;
    }
  }
  for (const root of [
    ...roots,
    ...referenceOnly,
    ...(checks[language] ?? []),
  ].sort()) {
    if (lstatSync(join(base, root), { throwIfNoEntry: false })) {
      walk(root);
    }
  }
  return files;
}

function save(path, content) {
  const compressed = path.endsWith('.gz');
  if (check) {
    const local = readFileSync(path);
    if ((compressed ? gunzipSync(local) : local).toString() !== content) {
      throw new Error(`Source drift: ${path}`);
    }
  } else {
    writeFileSync(path, compressed ? gzipSync(content, { level: 9 }) : content);
  }
}

const index = {};
for (const language of Object.keys(profiles)) {
  const base = join(directory, language);
  const revision = pins[language];
  if (
    !/^[a-f0-9]{40}$/.test(revision) ||
    !readFileSync(join(base, 'LICENSE'), 'utf8').includes(
      'released into the public domain'
    )
  ) {
    throw new Error(`Check revision and license for ${language}`);
  }
  const files = collect(base, language);
  const workflows = {};
  for (const [path, { text }] of Object.entries(files)) {
    if (path.startsWith('.github/workflows/')) {
      const workflow = parse(text);
      workflows[path] = Object.keys(workflow.jobs);
    }
  }
  if (!Object.keys(workflows).length) {
    throw new Error(`Missing workflows in ${language}`);
  }
  const data = JSON.stringify(files);
  index[language] = {
    revision,
    sha256: digest(data),
    count: Object.keys(files).length,
  };
  save(`js/templates/${language}.json.gz`, data);
  const rows = Object.entries(files).map(([path, { text }]) =>
    [path, digest(text), ...(workflows[path] ?? [])].join('\t')
  );
  save(`${evidence}/${language}.tsv`, `${rows.join('\n')}\n`);
}
save('js/templates/index.json', `${JSON.stringify(index, null, 2)}\n`);
