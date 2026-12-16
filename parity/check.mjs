import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as policy from '../js/policy.js';
import * as api from '../js/index.js';
const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const json = (name) => JSON.parse(read(`parity/${name}.json`));
const inventory = json('inventory');
const cases = json('cases');
const pins = json('pins');
const sha = (text) => createHash('sha256').update(text).digest('hex');
const keys = (value) => Object.keys(value).sort();
assert.deepEqual(keys(inventory), [
  'adapters',
  'carried',
  'contracts',
  'incomplete',
  'native',
  'shared',
]);
assert.deepEqual(inventory.incomplete, []);
assert.deepEqual(inventory.carried, []);
assert.deepEqual(inventory.contracts, [
  'cli',
  'library',
  'stdout',
  'stderr',
  'exit',
  'persistence',
  'delivery-refusal',
]);
assert.deepEqual(inventory.native, keys(policy));
assert.deepEqual(keys(cases), inventory.native);
assert.deepEqual(inventory.shared, [
  'discover',
  'doctor',
  'migrate',
  'plan',
  'run',
  'deliver',
]);
assert.deepEqual(
  keys(api),
  [
    ...inventory.native,
    'checklist',
    'configure',
    'deliver',
    'deliveryPlan',
    'diagnose',
    'discover',
    'links',
    'migrate',
    'plan',
    'profiles',
    'renderWorkflow',
    'run',
    'stages',
  ].sort()
);
const languages = keys(api.profiles).filter((language) => language !== 'js');
assert.deepEqual(keys(inventory.adapters), languages);
assert.deepEqual(keys(pins.targets), languages);
for (const [name, rows] of Object.entries(cases)) {
  assert.ok(rows.length >= 4);
  for (const [a, b, c, expected] of rows) {
    assert.equal(policy[name](a, b, c), expected);
  }
}
assert.equal(sha(read('js/policy.js')), pins.source);
for (const language of languages) {
  const paths = inventory.adapters[language];
  assert.ok(paths.length > 0);
  for (const path of paths) {
    assert.ok(path.startsWith(`${language}/`));
    assert.match(read(path), /\brun\b|\bRun\b|ci_run/);
  }
  const { path, sha256 } = pins.targets[language];
  assert.equal(sha(read(path)), sha256, path);
}
for (const [file, digest] of Object.entries(pins.evidence)) {
  assert.equal(sha(read(file)), digest, file);
}
for (const { language, path, steps } of api.configure()) {
  assert.equal(path, language);
  const clients = language === 'cpp' ? ['c', 'cpp'] : [language];
  assert.deepEqual(
    steps.test,
    clients.map((id) => ['node', '../parity/test.mjs', id])
  );
}
assert.deepEqual(
  api
    .configure()
    .map((p) => p.language)
    .sort(),
  keys(api.profiles)
);
