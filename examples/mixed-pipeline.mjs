// Run from this checkout with Node, npm, Go, Python 3 and PHP on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { discover, migrate, run } from '../js/index.js';

const root = mkdtempSync(join(tmpdir(), 'mixed pipeline '));
const ref = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();
function client(command, ...args) {
  const output = execFileSync(command, [...args, '--root', root], {
    env: { ...process.env, CI_CD_ENGINE: resolve('bin/ci-cd.js') },
    encoding: 'utf8',
  });
  return JSON.parse(output);
}

try {
  mkdirSync(join(root, 'api'));
  mkdirSync(join(root, 'ui'));
  writeFileSync(join(root, 'api/go.mod'), 'module example\n\ngo 1.21\n');
  writeFileSync(
    join(root, 'api/example_test.go'),
    'package api\nimport "testing"\nfunc TestExample(t *testing.T) {}\n'
  );
  writeFileSync(
    join(root, 'ui/package.json'),
    JSON.stringify({
      name: 'ui',
      private: true,
      scripts: { test: 'node --test' },
    })
  );
  writeFileSync(
    join(root, 'ui/example.test.js'),
    'require("node:test").test("passes", () => {});\n'
  );
  process.env.npm_config_offline = 'true';
  execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts'], {
    cwd: join(root, 'ui'),
  });

  console.table(discover(root));
  console.table(migrate(root, { ref, apply: true }), ['action', 'path']);
  assert.deepEqual(
    client('python3', 'python/ci_cd.py', 'migrate', '--ref', ref, '--check'),
    []
  );
  const report = client('php', 'php/CiCd.php', 'doctor', '--json');
  assert.deepEqual(report.errors, []);
  assert.deepEqual(
    report.projects.map((p) => p.id),
    ['go:api', 'js:ui']
  );
  assert.deepEqual(report.checks.test, ['.github/workflows/ci-cd.yml']);
  console.log('Missing checks', report.missing);
  console.log('Commands completed', run(root));
} finally {
  rmSync(root, { recursive: true, force: true });
}
