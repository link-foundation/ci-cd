// Only entry points belong here. Imported modules, fixtures, and tests travel
// with the programs, but a library import must never count as a passing check.
const libraries = new Set(
  `
action-pins anonymous-package artifact-files artifact-transport bootstrap-dependencies
check-staged-formatting cpp_project debug-print fetch-with-retries format-release-notes-helpers
git-comparison git-push github-actions-log github-api github-api-evidence github-release-state
github_cli github_retry green-base js-paths land-via-pull-request lint-changed-files
lychee-report markdown-lines metadata npm-registry nuget-auth package-info parse-changeset
pr-comparison preview-paths print-untrusted project-version publish-failure-classifier
publish-retry push-failure-classifier registries release-assets release-metadata release-naming
release-publication release_naming reuse run-command use-module verify-version-commit version-lock
bootstrap ci/runner-acquisition
`
    .trim()
    .split(/\s+/)
);

function interpreter(extension, text) {
  if (extension === 'rs') {
    return text.startsWith('#!/usr/bin/env rust-script')
      ? 'rust-script'
      : undefined;
  }
  if (extension === 'mjs') {
    return text.startsWith('#!/usr/bin/env bun') ? 'bun' : 'node';
  }
  return { sh: 'bash', php: 'php', py: 'python3' }[extension];
}

export function taskIndex(language, files) {
  const tasks = {};
  for (const [path, { text }] of Object.entries(files)) {
    const match =
      /^(?:scripts|swift\/ci)\/((?:ci\/)?[\w-]+)\.(sh|php|mjs|py|rs)$/.exec(
        path
      );
    if (!match || libraries.has(match[1]) || match[1] === 'test_secretlint') {
      continue;
    }
    const [, stem, extension] = match;
    const command = interpreter(extension, text);
    if (command) {
      const name = stem.replaceAll('_', '-');
      if (Object.hasOwn(tasks, name)) {
        throw new Error(`Ambiguous task: ${name}`);
      }
      tasks[name] = [command, path];
    }
  }
  if (language === 'js') {
    // Match release.yml even for legacy Bun shebangs.
    for (const task of Object.values(tasks)) {
      if (task[0] === 'bun') {
        task[0] = 'node';
      }
    }
  }
  if (language === 'go') {
    // This standalone scanner and its logging module use only node built-ins.
    tasks['check-file-size'][0] = 'node';
  }
  addExternalTasks(tasks, language, files);
  const sizes = {
    js: ['check-file-line-limits'],
    swift: ['check-swift'],
    kotlin: ['ci', 'files'],
  };
  const [size, ...args] = sizes[language] ?? ['check-file-size'];
  tasks.size = [...tasks[size], ...args];
  return tasks;
}

// These checks are invoked from workflows outside scripts/ and swift/ci/.
function addExternalTasks(tasks, language, files) {
  if (language === 'rust') {
    tasks['check-secrets'] = ['node', '.github/scripts/check-secrets.mjs'];
    tasks['test-extract-artifacts'] = [
      'python3',
      'experiments/issue-223-artifact-tests.py',
    ];
    tasks['dependency-policy'] = [
      'node',
      '.github/dependency-policy/check.mjs',
    ];
  }
  if (language === 'csharp') {
    for (const [issue, name] of [
      [82, 'local-package'],
      [108, 'locked-audit'],
    ]) {
      tasks[`verify-${name}`] = [
        'bash',
        `experiments/issue-${issue}/verify-${name}.sh`,
      ];
    }
  }
  if (language === 'java') {
    for (const path of Object.keys(files)) {
      const test = /^experiments\/([\w-]+)\.test\.mjs$/.exec(path);
      if (test) {
        tasks[`test-${test[1]}`] = ['node', path];
      }
    }
  }
}
