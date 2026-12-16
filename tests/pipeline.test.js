import { dependencyDigest } from '../parity/dependencies.mjs';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Parser } from 'links-notation';
import { parse } from 'yaml';
import * as ci from '../js/index.js';

function fixture(files, check) {
  const root = mkdtempSync(join(tmpdir(), 'pipeline test '));
  function put(path, data = '') {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  try {
    files.forEach((file) => put(file));
    check(root, put);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const cases = JSON.parse(readFileSync('parity/cases.json', 'utf8'));
const ref = 'a'.repeat(40);
const workflow = '.github/workflows/ci-cd.yml';
const files = {
  js: 'package.json',
  rust: 'Cargo.toml',
  python: 'pyproject.toml',
  cpp: 'CMakeLists.txt',
  csharp: 'A.sln',
  java: 'pom.xml',
  kotlin: 'build.gradle.kts',
  php: 'composer.json',
  go: 'go.mod',
  swift: 'Package.swift',
};

describe('Shared CI/CD contracts', () => {
  for (const [name, rows] of Object.entries(cases)) {
    it(name, () => {
      for (const [a, b, c, expected] of rows) {
        assert.equal(ci[name](a, b, c), expected);
      }
    });
  }

  it('selects all ten single-language templates and supplies runnable test arguments', () => {
    for (const [language, file] of Object.entries(files)) {
      fixture([file], (root) => {
        assert.deepEqual(ci.discover(root), [{ language, path: '.' }]);
        assert.ok(ci.plan(root).some((c) => c.stage === 'test' && c.argv[0]));
      });
    }
  });

  it('includes separate packages once, excludes vendored projects and scopes changes', () => {
    fixture(
      [
        ...Object.entries(files).map(([lang, file]) => `${lang}/${file}`),
        'go/other/go.mod',
        'vendor/php/composer.json',
        'node_modules/lib/package.json',
        'apps/web/package.json',
      ],
      (root) => {
        assert.equal(ci.discover(root).length, 11);
        const selected = (changed) =>
          new Set(ci.plan(root, { changed }).map((c) => c.project));
        assert.deepEqual([...selected(['go/pkg/main.go'])], ['go:go']);
        assert.equal(selected(['shared/data.json']).size, 11);
        assert.equal(selected(['README.md']).size, 0);
        assert.equal(selected([]).size, 0);
      }
    );
  });

  it('previews, applies and synchronizes a pinned workflow without altering local policy', () => {
    fixture(['go.mod', '.github/workflows/other.yml'], (root, put) => {
      put(
        '.github/workflows/other.yml',
        'on: push\njobs: {test: {steps: [{run: go test ./...}]}}'
      );
      const before = ci.diagnose(root);
      assert.ok(before.missing.includes('release'));
      assert.deepEqual(before.checks.test, ['.github/workflows/other.yml']);
      assert.ok(ci.checklist(before).includes('[ ] release'));
      assert.ok(new Parser().parse(ci.links(before)).length > 10);
      const changes = ci.migrate(root, { ref });
      assert.equal(changes.length, 2);
      assert.equal(existsSync(join(root, workflow)), false);
      assert.deepEqual(ci.migrate(root, { ref, apply: true }), changes);
      assert.deepEqual(ci.migrate(root, { ref }), []);
      assert.deepEqual(ci.diagnose(root).checks.synchronized, [workflow]);
      const config =
        '{"projects":[{"path":".","language":"go","steps":{"test":[["custom"]]}}]}';
      put('ci-cd.json', config);
      const next = 'b'.repeat(40);
      assert.equal(ci.migrate(root, { ref: next, apply: true }).length, 1);
      const jobs = parse(readFileSync(join(root, workflow), 'utf8')).jobs;
      assert.equal(jobs.checks.steps[1].uses, `link-foundation/ci-cd@${next}`);
      assert.equal(readFileSync(join(root, 'ci-cd.json'), 'utf8'), config);
      put(workflow, 'user content');
      assert.throws(() => ci.migrate(root, { ref, apply: true }), /customized/);
      assert.equal(readFileSync(join(root, workflow), 'utf8'), 'user content');
      assert.throws(() => ci.migrate(root, { ref: 'main' }), /SHA/);
      assert.ok(ci.diagnose(root).errors.length);
    });
  });

  it('rejects unknown, empty, escaping, duplicate and malformed plans', () => {
    fixture([], (root) => {
      const project = { path: '.', language: 'go' };
      assert.ok(ci.diagnose(root).errors.length);
      for (const projects of [
        [],
        [project, project],
        [{ ...project, path: '../bad' }],
        [{ ...project, language: 'unknown' }],
        [{ ...project, steps: { test: [] } }],
        [{ ...project, steps: { test: 'true' } }],
        [{ ...project, steps: { typo: [] } }],
      ]) {
        assert.throws(() => ci.configure(root, { projects }));
      }
      if (process.platform !== 'win32') {
        symlinkSync(tmpdir(), join(root, '.github'));
        assert.throws(
          () => ci.migrate(root, { ref, apply: true }),
          /symlink|No projects/
        );
        assert.throws(
          () =>
            ci.configure(root, { projects: [{ ...project, path: '.github' }] }),
          /symlink/
        );
      }
    });
  });

  it('runs argv in project directories, stops on error and isolates writers', () => {
    fixture(['lib/go.mod'], (root, put) => {
      const steps = {
        lint: [],
        build: [],
        test: [
          [
            'node',
            '-e',
            "require('fs').writeFileSync('out',process.argv[1])",
            'a; b',
          ],
        ],
        publish: [['never-publish']],
        preflight: [['check']],
      };
      const config = { projects: [{ language: 'go', path: 'lib', steps }] };
      assert.equal(ci.run(root, { config }), 1);
      assert.equal(readFileSync(join(root, 'lib/out'), 'utf8'), 'a; b');
      steps.test = [['node', '-e', 'process.exit(9)'], ['never-run']];
      assert.throws(() => ci.run(root, { config }), /test failed: 9/);
      put('ci-cd.json', JSON.stringify(config));
      assert.throws(
        () => ci.deliveryPlan(root, { GITHUB_EVENT_NAME: 'pull_request' }),
        /push/
      );
      const git = (...args) =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
      git('init', '-q', '-b', 'main');
      git('add', '.');
      git(
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        'commit',
        '-qm',
        'fixture'
      );
      const env = {
        GITHUB_SHA: ref,
        GITHUB_EVENT_NAME: 'push',
        GITHUB_REF: 'refs/heads/main',
        CI_CD_DEFAULT_BRANCH: 'main',
      };
      assert.throws(() => ci.deliveryPlan(root, env), /mismatch/);
      env.GITHUB_SHA = git('rev-parse', 'HEAD');
      const delivery = ci.deliveryPlan(root, env);
      assert.deepEqual(delivery.preflight[0].argv, ['check']);
      assert.deepEqual(delivery.writes[0].argv, ['never-publish']);
    });
  });
});

describe('template adoption', () => {
  it('plans each surveyed template from its pinned top-level inventory', () => {
    const templates = JSON.parse(
      readFileSync('dev/log/issues/9/pulls/10/templates.json', 'utf8')
    );
    assert.deepEqual(
      Object.keys(templates).sort(),
      Object.keys(ci.profiles).sort()
    );
    for (const [language, template] of Object.entries(templates)) {
      fixture(template.root, (root) => {
        const project = `${language}:.`;
        const steps = ci.plan(root, { project });
        assert.ok(
          steps.some((s) => s.project === project && s.stage === 'test'),
          language
        );
        assert.ok(steps.every((s) => s.project === project));
        assert.throws(
          () => ci.plan(root, { project: 'unknown' }),
          /Unknown project/
        );
      });
    }
  });

  it('wires the Rust template jobs to the tested revision and runs every client', () => {
    const { jobs } = parse(
      readFileSync('.github/workflows/native.yml', 'utf8')
    );
    const gate = jobs['javascript-first'];
    assert.equal(gate.uses, './.github/workflows/javascript-first-gate.yml');
    assert.equal(gate.with['rust-template-applied'], true);
    assert.equal(gate.with['source-sha'], '${{ github.sha }}');
    assert.match(gate.with['parity-command'], /parity\/check.mjs/);
    assert.match(gate.with['translation-command'], /generate.mjs --check/);
    assert.deepEqual(
      jobs.native.strategy.matrix.language.sort(),
      Object.keys(files)
        .filter((l) => l !== 'js')
        .sort()
    );
    assert.deepEqual(jobs.native.needs, ['javascript-first']);
    assert.match(jobs.native.if, /javascript-first.result == 'success'/);
    assert.equal(
      jobs.native.steps[0].with.ref,
      '${{ needs.javascript-first.outputs.tested-sha }}'
    );
    assert.equal(ci.configure().length, 10);
  });
});

it('respects explicit source-only language roots and project selection', () => {
  assert.equal(ci.discover().length, 10);
  assert.deepEqual(
    ci.plan('.', { project: 'rust:rust' }).map((s) => s.argv),
    [['node', '../parity/test.mjs', 'rust']]
  );
});

it('preflights before testing and publishes only after all checks pass', () => {
  fixture(['go.mod'], (root, put) => {
    const mark = (name) => [
      'node',
      '-e',
      `require("fs").appendFileSync("log","${name} ")`,
    ];
    const steps = {
      preflight: [mark('auth')],
      test: [mark('test')],
      publish: [mark('publish')],
      deploy: [mark('deploy')],
    };
    const save = () =>
      put(
        'ci-cd.json',
        JSON.stringify({
          projects: [{ language: 'go', path: '.', inherit: false, steps }],
        })
      );
    save();
    const git = (...args) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      'commit',
      '-qm',
      'fixture'
    );
    const env = {
      ...process.env,
      GITHUB_SHA: git('rev-parse', 'HEAD'),
      GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'push',
      CI_CD_DEFAULT_BRANCH: 'main',
    };
    const deliver = () =>
      execFileSync('node', ['bin/ci-cd.js', 'deliver', '--root', root], {
        env,
        stdio: 'pipe',
      });
    deliver();
    assert.equal(
      readFileSync(join(root, 'log'), 'utf8'),
      'auth test publish deploy '
    );
    steps.test.push(['node', '-e', 'process.exit(1)']);
    save();
    assert.throws(deliver, /Tracked files changed/);
    git('add', 'ci-cd.json');
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      'commit',
      '-qm',
      'Fail check'
    );
    env.GITHUB_SHA = git('rev-parse', 'HEAD');
    assert.throws(deliver, /test failed/);
    assert.equal(
      readFileSync(join(root, 'log'), 'utf8'),
      'auth test publish deploy auth test '
    );
  });
});

it('keeps translation pins stable for release version bumps and rejects dependency drift', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const before = dependencyDigest(lock);
  lock.version = '9.0.0';
  lock.packages[''].version = lock.version;
  assert.equal(dependencyDigest(lock), before);
  lock.packages['node_modules/links-notation'].integrity = 'changed';
  assert.notEqual(dependencyDigest(lock), before);
});
