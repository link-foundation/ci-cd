import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  symlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { it } from 'test-anywhere';
import { itUnless, noPosixShell, sandboxed } from './helpers/skip.js';
import { parse } from 'yaml';
import * as ci from '../js/package.js';

function fixture(check) {
  const root = mkdtempSync(join(tmpdir(), 'template tasks '));
  const put = (path, text) => {
    const dest = join(root, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, text);
  };
  const cli = (args, status = 0, env = {}) => {
    const result = spawnSync(
      'node',
      ['bin/ci-cd.js', '--root', root, ...args],
      { encoding: 'utf8', env: { ...process.env, ...env } }
    );
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stderr + result.stdout);
    return result.stdout;
  };
  try {
    check(root, put, cli);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function verifyLocalActions(workflow, catalog) {
  for (const job of Object.values(workflow.jobs)) {
    for (const step of [job, ...(job.steps ?? [])]) {
      if (step.uses?.startsWith('./.github/')) {
        const local = step.uses.slice(2);
        assert.ok(
          catalog.files.some(
            (name) => name === local || name.startsWith(`${local}/`)
          ),
          local
        );
      }
    }
  }
}

const evidence = 'dev/log/issues/9/pulls/10';
const pins = JSON.parse(readFileSync(`${evidence}/revisions.json`));
itUnless(sandboxed, noPosixShell)(
  'keeps version writer helpers out of git status and git add -A',
  () => {
    fixture((root, put, cli) => {
      const init = spawnSync('git', ['init', '-q'], { cwd: root });
      assert.equal(init.status, 0);
      // Intercept the interpreters before any release code runs.
      for (const command of ['python3', 'bun']) {
        put(
          `.git/${command}`,
          `#!/bin/sh
set -eu
test -f "$1"
git status --porcelain
git add --dry-run -A
echo "$1"
`
        );
        chmodSync(join(root, '.git', command), 0o755);
      }
      for (const language of ['go', 'cpp', 'python']) {
        const entry = cli(['task', language, 'version-and-commit'], 0, {
          PATH: `${join(root, '.git')}:${process.env.PATH}`,
        }).trim();
        assert.match(
          entry,
          /^\/[^\n]+\/scripts\/version[-_]and[-_]commit\.(mjs|py)$/
        );
        assert.equal(existsSync(entry), false);
        cli(['task', language, 'version-and-commit'], 2, {
          PATH: `${join(root, '.git')}:${process.env.PATH}`,
          TMPDIR: root,
        });
      }
    });
  }
);

it('covers every pinned script, helper, action, workflow and job in the source inventory', () => {
  assert.deepEqual(Object.keys(ci.profiles).sort(), Object.keys(pins).sort());
  for (const [language, revision] of Object.entries(pins)) {
    const catalog = ci.template(language);
    assert.equal(catalog.revision, revision);
    const rows = readFileSync(`${evidence}/${language}.tsv`, 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split('\t'));
    assert.deepEqual(
      catalog.files,
      rows.map(([path]) => path)
    );
    for (const [path, digest, ...jobs] of rows) {
      const text = ci.templateFile(language, path);
      assert.equal(
        createHash('sha256').update(text).digest('hex'),
        digest,
        path
      );
      if (path.startsWith('.github/workflows/')) {
        assert.ok(jobs.length);
        const file = path.split('/').pop();
        assert.deepEqual(catalog.workflows[file], jobs);
        const workflow = parse(text);
        assert.deepEqual(
          ci.templateJob(language, file, jobs[0]),
          workflow.jobs[jobs[0]]
        );
        verifyLocalActions(workflow, catalog);
      }
    }
    assert.ok(catalog.tasks.size);
    for (const [name, argv] of Object.entries(catalog.tasks)) {
      assert.ok(catalog.files.includes(argv[1]), name);
      assert.deepEqual(ci.taskCommand(language, name, ['a b', '--flag']), [
        ...argv,
        'a b',
        '--flag',
      ]);
    }
  }
});

it('handles empty outputs on matrix legs that skip the action and requires a count on Go', () => {
  const workflow = parse(readFileSync('.github/workflows/native.yml', 'utf8'));
  const { steps } = workflow.jobs.native;
  const reader = steps.find(({ id }) => id === 'changes');
  const check = steps.find((step) => step.env?.COUNT);
  assert.equal(reader.if, "matrix.language == 'go'");
  assert.equal(check.if, reader.if);
  assert.equal(
    check.env.COUNT,
    "${{ fromJSON(steps.changes.outputs.results || '{}').changeset_count }}"
  );
  assert.ok(check.run.includes('[[ "$COUNT" =~ ^[0-9]+$ ]]'));
});

it('runs the real changeset reader without a scripts tree and preserves Actions outputs', () => {
  fixture((root, put, cli) => {
    put('package.json', '{"name":"demo","version":"1.0.0"}');
    put('.changeset/note.md', "---\n'demo': minor\n---\n\nFeature\n");
    put('.changeset/other.md', "---\n'other': patch\n---\n\nOther\n");
    const output = join(root, 'output');
    const action = parse(readFileSync('action.yml', 'utf8'));
    const step = action.runs.steps.find(({ id }) => id === 'pipeline');
    assert.equal(
      action.outputs.results.value,
      '${{ toJSON(steps.pipeline.outputs) }}'
    );
    assert.ok(step.run.includes('--argv="$ARGS" -- "$FAMILY" "$TASK"'));
    assert.match(
      cli(['task', 'js', 'check-changesets'], 0, { GITHUB_OUTPUT: output }),
      /changeset_count=1/
    );
    assert.match(
      readFileSync(output, 'utf8'),
      /has_changesets=true\nchangeset_count=1/
    );
    assert.equal(existsSync(join(root, 'scripts')), false);
    put('scripts/check-artifact-archive.mjs', 'custom');
    assert.match(cli(['task', 'js', 'check-changesets']), /changeset_count=1/);
    assert.equal(
      readFileSync(join(root, 'scripts/check-artifact-archive.mjs'), 'utf8'),
      'custom'
    );
    assert.deepEqual(
      JSON.parse(
        cli(['template', 'js', '--workflow', 'release.yml', '--job', 'lint'])
      ),
      ci.templateJob('js', 'release.yml', 'lint')
    );
    assert.equal(
      cli(['template', 'js', '--file', 'scripts/check-changesets.mjs']),
      ci.templateFile('js', 'scripts/check-changesets.mjs')
    );
  });
});

it('runs a family task in a mixed pipeline, forwarding literal flags and failures', () => {
  fixture((root, put, cli) => {
    put('api/Main.java', 'class Main {}\n');
    put('go/go.mod', 'module demo');
    const config = {
      projects: [
        { language: 'go', path: 'go' },
        {
          language: 'java',
          path: 'api',
          inherit: false,
          steps: { test: [['@template', 'size', '--max-lines', '1']] },
        },
      ],
    };
    put('ci-cd.json', JSON.stringify(config));
    const options = { project: 'java:api' };
    assert.equal(ci.run(root, options), 1);
    put('api/Main.java', 'class Main {\n}\n');
    assert.throws(() => ci.run(root, options), /failed: 1/);
    assert.deepEqual(readdirSync(join(root, 'api')), ['Main.java']);
    assert.match(
      cli(['task', 'java', 'size', '--', '--max-lines', '1'], 1),
      /Main.java|Checking/
    );
    cli(['task', 'java', 'size', '--argv', '{"bad":1}'], 2);
    cli(['task', 'java', 'missing'], 2);
  });
});

it('checks drift and refuses conflicts or unsafe paths before creating files', () => {
  fixture((root, put, cli) => {
    const args = ['sync', 'go'];
    cli([...args, '--check'], 1);
    assert.deepEqual(readdirSync(root), []);
    put('scripts/version-and-commit.mjs', 'custom');
    assert.throws(() => ci.installTemplate(root, 'go'), /customized/);
    assert.deepEqual(readdirSync(join(root, 'scripts')), [
      'version-and-commit.mjs',
    ]);
    assert.throws(() => ci.templateFile('go', '../../package.json'), /Unknown/);
    assert.throws(() => ci.template('__proto__'), /Unknown/);
    assert.throws(() => ci.taskCommand('go', 'constructor'), /Unknown/);
    if (process.platform !== 'win32') {
      symlinkSync(tmpdir(), join(root, '.github'));
      assert.throws(
        () => ci.installTemplate(root, 'go', { group: 'all' }),
        /symlink/
      );
    }
  });
  fixture((root, put, cli) => {
    cli(['sync', 'swift', '--apply']);
    cli(['sync', 'swift', '--check']);
    assert.ok(existsSync(join(root, 'swift/ci/scope.py')));
    assert.ok(!existsSync(join(root, 'swift/ci/VERSION')));
    put('swift/ci/scope.py', 'local');
    cli(['sync', 'swift', '--check'], 1);
    cli(['sync', 'swift', '--apply'], 2);
    assert.equal(
      readFileSync(join(root, 'swift/ci/scope.py'), 'utf8'),
      'local'
    );
  });
});

it('aggregates real job outcomes and stable release bumps without exposing job outputs', () => {
  fixture((root, put, cli) => {
    const needs = {
      lint: { result: 'success', outputs: { key: 'private' } },
      test: { result: 'skipped' },
    };
    const env = { NEEDS_JSON: JSON.stringify(needs) };
    assert.equal(ci.checkJobs(needs).ok, true);
    const output = cli(['gate', 'test', 'build'], 1, env);
    assert.ok(!output.includes('private'));
    assert.deepEqual(JSON.parse(output).failed, ['test', 'build']);
    assert.equal(ci.checkJobs({ test: { result: 'skipped' } }).ok, false);
    assert.throws(() => ci.checkJobs({}));
    for (const result of ['failure', 'cancelled', 'unknown']) {
      assert.equal(ci.checkJobs({ ...needs, build: { result } }).ok, false);
    }
    assert.equal(cli(['version', '3.5.8', 'minor', 'patch']).trim(), '3.6.0');
    assert.equal(
      ci.nextVersion('9007199254740992.4.3', ['major']),
      '9007199254740993.0.0'
    );
    assert.throws(() => ci.nextVersion('01.0.0', ['patch']));
    assert.throws(() => ci.nextVersion('1.0.0', []));
  });
});

it('keeps existing scripts intact and cleans up missing helpers on a failed task', () => {
  fixture((root, put, cli) => {
    const path = 'scripts/check-changesets.mjs';
    const entry = ci.templateFile('js', path);
    put(path, entry);
    put('package.json', '{}');
    cli(['task', 'js', 'check-changesets'], 1);
    assert.equal(readFileSync(join(root, path), 'utf8'), entry);
    assert.deepEqual(readdirSync(join(root, 'scripts')), [
      'check-changesets.mjs',
    ]);
  });
});

it('distinguishes configured checks, disabled steps and real template action calls', () => {
  fixture((root, put) => {
    put('go.mod', 'module demo');
    put(
      '.github/workflows/test.yml',
      `on:
  pull_request:
    paths: ['src/**']
jobs:
  check:
    steps:
      - run: |
          # npm test
          echo "publish"
      - if: false
        run: gitleaks
      - uses: link-foundation/ci-cd@${'a'.repeat(40)}
        with:
          language: go
          task: size
`
    );
    const report = ci.diagnose(root);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.checks.size, ['.github/workflows/test.yml']);
    assert.ok(report.checks.changes.length);
    for (const signal of ['release', 'test', 'secrets']) {
      assert.ok(report.missing.includes(signal));
    }
    put(
      'ci-cd.json',
      JSON.stringify({
        projects: [
          {
            language: 'go',
            path: '.',
            steps: { lint: [['@template', 'detect-code-changes']] },
          },
        ],
      })
    );
    ci.migrate(root, { ref: 'b'.repeat(40), apply: true });
    assert.ok(
      ci.diagnose(root).checks.changes.includes('.github/workflows/ci-cd.yml')
    );
  });
});

it('recognizes literal CLI tasks without crediting inspections or disabled jobs and steps', () => {
  fixture((root, put) => {
    put('go.mod', 'module demo');
    const file = '.github/workflows/check.yml';
    put(
      file,
      `on: push
jobs:
  disabled:
    if: \${{ false }}
    steps:
      - run: npm test
  active:
    runs-on: ubuntu-24.04
    steps:
      - if: \${{false}}
        run: gitleaks
      - run: |
          ci-cd task go size --root backend
          node bin/ci-cd.js task js check-changesets
          ci-cd template js --workflow release.yml --job publish
          ci-cd sync js --group scripts --check
`
    );
    const report = ci.diagnose(root);
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.checks.size, [file]);
    assert.deepEqual(report.checks.version, [file]);
    for (const signal of ['release', 'test', 'secrets']) {
      assert.ok(report.missing.includes(signal), signal);
    }
  });
});

it('checks actual runner labels before crediting matrix pins', () => {
  fixture((root, put) => {
    put('go.mod', 'module demo');
    const file = '.github/workflows/check.yml';
    const check = (labels) => {
      put(
        file,
        `on: push
jobs:
  test:
    strategy:
      matrix:
        os: [ubuntu-24.04]
        include:
          - os: ${labels}
    runs-on: \${{ matrix.os }}
    steps:
      - run: go test ./...
`
      );
      return ci.diagnose(root).checks.runnerPins;
    };
    assert.deepEqual(check('macos-latest'), []);
    assert.deepEqual(check('${{ inputs.runner }}'), []);
    assert.deepEqual(check('macos-15'), [file]);
  });
});

it('finds checks in the actual workflow commands of every pinned family', () => {
  const extra = {
    go: ['format'],
    java: ['format'],
    cpp: ['secrets'],
    swift: ['format', 'preflight', 'secrets'],
    kotlin: ['format', 'recovery'],
    php: ['recovery'],
  };
  const gaps = [];
  for (const language of Object.keys(pins)) {
    fixture((root, put) => {
      put(
        'ci-cd.json',
        JSON.stringify({ projects: [{ language, path: '.' }] })
      );
      if (ci.template(language).files.includes('package.json')) {
        put('package.json', ci.templateFile(language, 'package.json'));
      }
      ci.installTemplate(root, language, { group: 'workflows' });
      const report = ci.diagnose(root);
      assert.deepEqual(report.errors, [], language);
      for (const signal of [
        'changes',
        'size',
        'test',
        'version',
        'release',
        ...(extra[language] ?? []),
      ]) {
        if (report.missing.includes(signal)) {
          gaps.push(`${language} ${signal}`);
        }
      }
    });
  }
  assert.deepEqual(gaps, []);
});

it('reports optional npm stages only when the project defines them', () => {
  fixture((root, put) => {
    put(
      'web/package.json',
      '{"scripts":{"test":"node --test","lint":"eslint ."}}'
    );
    ci.migrate(root, { apply: true, ref: 'e'.repeat(40) });
    const report = ci.diagnose(root);
    assert.ok(report.checks.lint.length);
    assert.ok(report.missing.includes('build'));
    assert.ok(report.missing.includes('format'));
    put('web/package.json', '{"scripts":{"build":"tsc"}}');
    const updated = ci.diagnose(root);
    assert.ok(updated.checks.build.length);
    assert.ok(updated.missing.includes('lint'));
  });
});

it('keeps package identities, versions and pending upstream releases out of sync', () => {
  fixture((root) => {
    ci.installTemplate(root, 'swift', { group: 'all' });
    assert.equal(existsSync(join(root, 'swift/ci/VERSION')), false);
    assert.equal(
      existsSync(join(root, 'swift/ci/changesets/ci-recovery.md')),
      false
    );
    assert.equal(existsSync(join(root, 'Package.swift')), false);
    assert.ok(ci.templateFile('swift', 'Package.swift').includes('Package('));
    assert.ok(ci.templateFile('js', 'package.json').includes('lint-staged'));
  });
});

it('maps direct interpreter invocations in pinned workflow and action steps to callable tasks', () => {
  for (const language of Object.keys(pins)) {
    const { tasks, files } = ci.template(language);
    const entryPoints = new Set(Object.values(tasks).map(([, path]) => path));
    const calls =
      /(?:^|[\s"'])(?:bun|node|php|bash|python3?|rust-script)\s+(?:run\s+)?["']?(?:\.\/)?((?:scripts|swift\/ci|experiments)\/[\w./-]+\.(?:py|mjs|sh|php|rs))\b/gm;
    for (const path of files.filter(
      (file) => file.endsWith('.yml') || file.endsWith('.yaml')
    )) {
      for (const [, entry] of ci.templateFile(language, path).matchAll(calls)) {
        assert.ok(entryPoints.has(entry), `${language} ${path} needs ${entry}`);
      }
    }
  }
});

itUnless(sandboxed, noPosixShell)(
  'runs both Rust prerequisites without counting the dispatcher as checkout drift',
  () => {
    fixture((root, put, cli) => {
      const git = (...args) => {
        const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        return result.stdout.trim();
      };
      git('init', '-q');
      put('port.js', 'export const ok = true;\n');
      git('add', 'port.js');
      git(
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=fixture@example.invalid',
        'commit',
        '-qm',
        'port'
      );
      const env = {
        EXPECTED_SHA: git('rev-parse', 'HEAD'),
        JAVASCRIPT_COMMAND: 'test -f port.js',
        PARITY_COMMAND: 'test ! -e scripts',
        TRANSLATION_COMMAND: 'git diff --exit-code',
        PROJECT_DIRECTORY: '.',
        GITHUB_OUTPUT: '',
      };
      for (const gate of [
        'run-javascript-first',
        'run-javascript-first-auto',
      ]) {
        const args = ['task', 'rust', gate];
        assert.match(cli(args, 0, env), /TRANSLATION_COMMAND/);
        cli(args, 1, { ...env, TRANSLATION_COMMAND: 'touch drift' });
        rmSync(join(root, 'drift'));
        assert.equal(git('status', '--porcelain'), '');
      }
    });
  }
);

it('packages pipeline checks invoked outside the main script trees', () => {
  fixture((root, put, cli) => {
    const args = ['sync', 'kotlin', '--group', 'checks'];
    cli([...args, '--check'], 1);
    cli([...args, '--apply']);
    cli([...args, '--check']);
    assert.deepEqual(readdirSync(root), ['tests']);
    put('tests/reporter.cjs', 'custom');
    cli([...args, '--apply'], 2);
    assert.equal(
      readFileSync(join(root, 'tests/reporter.cjs'), 'utf8'),
      'custom'
    );
  });
  for (const [language, path] of [
    ['csharp', 'experiments/issue-82/verify-lint-integrations.sh'],
    ['csharp', 'experiments/issue-108/verify-actionlint-exception.sh'],
    ['java', 'experiments/ci-dependencies.test.mjs'],
    ['rust', 'experiments/issue-223-artifact-tests.py'],
    ['rust', 'examples/javascript-first/Cargo.lock'],
    ['js', 'examples/javascript-first/native-check.mjs'],
    ['swift', 'experiments/test_pipeline.py'],
    ['kotlin', 'tests/reporter.cjs'],
    ['python', 'tests/test_dependabot_health.py'],
    ['php', 'tests/Pipeline/WorkflowDependenciesTest.php'],
  ]) {
    assert.ok(ci.templateFile(language, path), path);
    fixture((root) => {
      const files = ci.compareTemplate(root, language, { group: 'checks' });
      assert.ok(files.some((file) => file.path === path));
    });
  }
});

itUnless(sandboxed, noPosixShell)(
  'stages lint probes and Rust script fixtures and preserves a customized probe on refusal',
  () => {
    fixture((root, put, cli) => {
      const probe = 'experiments/issue-82/verify-lint-integrations.sh';
      put(
        'mock/bash',
        `#!/bin/sh
set -eu
test -f "$1"
test -f .github/actionlint.yaml
test -f ${probe}
test -f experiments/issue-108/verify-actionlint-exception.sh
echo present
`
      );
      chmodSync(join(root, 'mock/bash'), 0o755);
      const env = { PATH: `${join(root, 'mock')}:${process.env.PATH}` };
      const args = ['task', 'csharp', 'lint-workflows'];
      assert.match(cli(args, 0, env), /present/);
      assert.deepEqual(readdirSync(root), ['mock']);
      put(
        'mock/bash',
        `#!/bin/sh
set -eu
test -f "$1"
test -f examples/javascript-first/Cargo.lock
test -f .github/actions/setup-buildx-resilient/action.yml
for input in $(grep -o 'experiments/[^ ]*' "$1"); do
  test -f "$input" || exit 1
done
echo present
`
      );
      assert.match(cli(['task', 'rust', 'test-scripts'], 0, env), /present/);
      assert.deepEqual(readdirSync(root), ['mock']);
      put(probe, 'custom');
      cli(args, 2, env);
      assert.equal(readFileSync(join(root, probe), 'utf8'), 'custom');
    });
  }
);
