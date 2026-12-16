import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new globalThis.URL('../', import.meta.url)));
const language = process.argv[2];
const build = mkdtempSync(join(tmpdir(), 'ci-cd-native-'));
const binary = join(build, 'client');
const env = {
  ...process.env,
  CI_CD_ENGINE: resolve('bin/ci-cd.js'),
  PYTHONDONTWRITEBYTECODE: '1',
  CARGO_BUILD_JOBS: '1',
  GOMAXPROCS: '2',
  DOTNET_PROCESSOR_COUNT: '2',
  DOTNET_CLI_TELEMETRY_OPTOUT: '1',
};
function compile(command, args, cwd = '.') {
  execFileSync(command, args, { cwd, env, stdio: 'inherit' });
}
function client() {
  switch (language) {
    case 'js':
      return ['node', env.CI_CD_ENGINE];
    case 'python':
      return ['python3', 'python/ci_cd.py'];
    case 'php':
      return ['php', 'php/CiCd.php'];
    case 'go':
      compile('go', ['build', '-p', '1', '-o', binary, './cmd/ci-cd'], 'go');
      break;
    case 'cpp':
    case 'c':
      compile(language === 'cpp' ? 'g++' : 'gcc', [
        '-Wall',
        '-Werror',
        'cpp/main.c',
        '-o',
        binary,
      ]);
      break;
    case 'java':
      compile('javac', ['-d', build, 'java/CiCd.java', 'java/Policy.java']);
      return ['java', '-cp', build, 'CiCd'];
    case 'kotlin':
      compile('kotlinc', [
        '-J-Xmx320m',
        'kotlin/CiCd.kt',
        'kotlin/Policy.kt',
        '-d',
        build,
      ]);
      return ['kotlin', '-cp', build, 'CiCdKt'];
    case 'swift':
      compile('swiftc', [
        '-j',
        '1',
        'swift/CiCd.swift',
        'swift/Policy.swift',
        'swift/main.swift',
        '-o',
        binary,
      ]);
      break;
    case 'csharp':
      compile('dotnet', [
        'build',
        'csharp',
        '--artifacts-path',
        build,
        '-m:1',
        '--disable-build-servers',
      ]);
      return ['dotnet', join(build, 'bin/CiCd/debug/CiCd.dll')];
    case 'rust': {
      const args = ['--locked', '--all-features', '-j', '1'];
      compile('cargo', ['fmt', '--all', '--', '--check'], 'rust');
      compile(
        'cargo',
        ['clippy', '--all-targets', ...args, '--', '-D', 'warnings'],
        'rust'
      );
      compile('cargo', ['test', ...args], 'rust');
      compile('cargo', ['build', '--release', ...args], 'rust');
      compile(
        'cargo',
        ['package', '--list', '--allow-dirty', '--locked'],
        'rust'
      );
      return [
        resolve(env.CARGO_TARGET_DIR ?? 'rust/target', 'release/ci-cd-rust'),
      ];
    }
    default:
      throw new Error('Specify a language');
  }
  return [binary];
}

function verify([cmd, ...prefix]) {
  function invoke(args, status = 0) {
    const result = spawnSync(cmd, [...prefix, ...args], {
      env,
      encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, `${args.join(' ')}: ${result.stderr}`);
    if (status) {
      assert.ok(result.stderr.trim() || status === 1);
    }
    return result.stdout.trim();
  }
  const cases = JSON.parse(readFileSync('parity/cases.json', 'utf8'));
  for (const [name, rows] of Object.entries(cases)) {
    for (const [a, b, c, expected] of rows) {
      assert.equal(
        invoke(['policy', name, ...[a, b, c].map(String)]),
        String(expected)
      );
    }
  }
  for (const bad of ['01', '2147483648', 'a']) {
    invoke(['policy', 'changeScope', '0', '0', bad], 2);
  }
  invoke(['policy', 'unknown', '1', '1', '1'], 2);
  const root = join(build, 'repository with spaces');
  mkdirSync(root);
  writeFileSync(join(root, 'go.mod'), 'module example\n');
  const cli = (args, status) => invoke([...args, '--root', root], status);
  assert.deepEqual(JSON.parse(cli(['discover'])), [
    { path: '.', language: 'go' },
  ]);
  assert.match(cli(['doctor', '--strict'], 1), /\[ \] synchronized/);
  assert.match(cli(['doctor', '--lino']), /observed-in|missing/);
  const migrate = ['migrate', '--ref', 'a'.repeat(40)];
  cli([...migrate, '--check'], 1);
  cli([...migrate, '--apply']);
  assert.deepEqual(JSON.parse(cli([...migrate, '--check'])), []);
  assert.equal(
    JSON.parse(cli(['doctor', '--json'])).checks.synchronized.length,
    1
  );
  const steps = {
    lint: [],
    build: [],
    test: [['node', '-e', 'console.log("checked")']],
  };
  writeFileSync(
    join(root, 'ci-cd.json'),
    JSON.stringify({ projects: [{ path: '.', language: 'go', steps }] })
  );
  assert.deepEqual(JSON.parse(cli(['plan']))[0].argv, steps.test[0]);
  assert.match(cli(['run']), /^checked/);
  cli(['deliver'], 2);
  cli(['unknown'], 2);
  console.log(`${language} parity passed`);
}

try {
  verify(client());
} finally {
  rmSync(build, { recursive: true, force: true });
}
