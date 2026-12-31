import { dependencyDigest } from './dependencies.mjs';
import { createTranslator } from '@link-foundation/universal-translator';
import { createHash } from 'node:crypto';
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import assert from 'node:assert/strict';
import { formatLinks, Link } from 'links-notation';
import { format, resolveConfig } from 'prettier';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const digest = (text) => createHash('sha256').update(text).digest('hex');
const translator = createTranslator();
const source = read('js/policy.js');
const ir = translator.toMeta(
  source.replaceAll('export function ', 'function '),
  'javascript'
);
const targets = {
  python: ['python/policy.py', (s) => s],
  rust: [
    'rust/src/policy.rs',
    (s) =>
      s
        .replace(/fn main\(\) \{\s*\}/, '')
        .replace(/^fn /gm, 'pub fn ')
        .replace(/^ {4}return (\d);\n}/gm, '    $1\n}'),
  ],
  go: [
    'go/policy.go',
    (s) =>
      s
        .replace('package main', 'package cicd')
        .replace(/func main\(\) \{\s*\}/, '')
        .replace(/^func (\w)/gm, (part) =>
          part.toUpperCase().replace('FUNC', 'func')
        ),
  ],
  cpp: [
    'cpp/policy.h',
    (s) =>
      `#pragma once\n${s.replace(/int main\(\) \{\s*\}/, '').replace(/^int /gm, 'static inline int ')}`,
  ],
  csharp: [
    'csharp/Policy.cs',
    (s) =>
      s
        .replace('class Program', 'public static class Policy')
        .replace(/\s*static void Main[\s\S]*$/, '\n}')
        .replaceAll('    static int ', '    public static int '),
  ],
  java: [
    'java/Policy.java',
    (s) =>
      s
        .replace('class Main', 'public class Policy')
        .replace(/\s*public static void main[\s\S]*$/, '\n}')
        .replaceAll('    static int ', '    public static int '),
  ],
  kotlin: ['kotlin/Policy.kt', (s) => s.replace(/fun main\(\) \{\s*\}/, '')],
  swift: ['swift/Policy.swift', (s) => s.replace(/^func /gm, 'public func ')],
  php: [
    'php/Policy.php',
    (s) => s.replace('<?php', '<?php\nnamespace LinkFoundation\\CiCd;'),
  ],
};
const outputs = {};
const lock = JSON.parse(read('package-lock.json')).packages[
  'node_modules/@link-foundation/universal-translator'
];
assert.equal(lock.version, '0.31.3');
assert.equal(
  lock.integrity,
  'sha512-sK8droiJkjg2v/iuKCr29hUri2k4gwMkPC7t8woHiiZomyPP5lz2lll3/pfn27f5vvXpR6Fxdr/GSGAsQnjprg=='
);
const pins = {
  translator: {
    commit: '110449b7430466d9701c3b14ba2c82ac9f2c2ceb',
    version: lock.version,
    integrity: lock.integrity,
  },
  lock: dependencyDigest(JSON.parse(read('package-lock.json'))),
  evidence: Object.fromEntries(
    [
      'parity/inventory.json',
      'parity/dependencies.mjs',
      'parity/test.mjs',
      'parity/cases.json',
      'ci-cd.json',
      'js/templates/index.json',
      'js/index.d.ts',
      'tests/template-tasks.test.js',
      ...readdirSync('examples/template-clients', { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
        .sort()
        .map((name) => `examples/template-clients/${name}`),
      ...Object.values(
        JSON.parse(read('parity/inventory.json')).adapters
      ).flat(),
    ].map((path) => [path, digest(read(path))])
  ),
  generator: digest(read('parity/generate.mjs')),
  source: digest(source),
  targets: {},
  sharedRuntime: {},
};
for (const [language, [path, adapt]] of Object.entries(targets)) {
  assert.deepEqual(translator.unsupportedConceptsOfMeta(ir, language), []);
  const text = translator.fromMeta(ir, language);
  const target = `${adapt(text).trimEnd()}\n`;
  outputs[path] = target;
  pins.targets[language] = { path, sha256: digest(target) };
}
for (const path of [
  'bin/ci-cd.js',
  ...[
    'package',
    'index',
    'projects',
    'paths',
    'release',
    'tasks',
    'templates',
    'catalog',
    'diagnostics',
    'migration',
    'run',
  ].map((name) => `js/${name}.js`),
]) {
  const text = read(path);
  let reason = 'ES module linking and host I/O stay in the shared engine';
  try {
    translator.toMeta(text, 'javascript');
  } catch (error) {
    reason = error.message;
  }
  pins.sharedRuntime[path] = { sha256: digest(text), reason };
}
const rows = ir.functions.map((fn) => [
  fn.name,
  ...fn.parameters.map((p) => [p.name, p.type]),
  ['returns', fn.returnType],
]);
const link = (value) =>
  Array.isArray(value) ? new Link(null, value.map(link)) : new Link(value);
outputs['parity/policy.lino'] = `${formatLinks(rows.map(link))}\n`;
for (const [file, data] of Object.entries({
  'parity/pins.json': pins,
  'parity/typed-ir.json': ir,
})) {
  outputs[file] = await format(JSON.stringify(data), {
    ...(await resolveConfig(file)),
    filepath: file,
  });
}
const temp = mkdtempSync(join(tmpdir(), 'ci-cd-translation-'));
try {
  for (const [path, content] of Object.entries(outputs)) {
    if (process.argv.includes('--check')) {
      const file = join(temp, basename(path));
      writeFileSync(file, content);
      assert.equal(read(path), read(file), `Translation drift: ${path}`);
    } else {
      writeFileSync(path, content);
    }
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
