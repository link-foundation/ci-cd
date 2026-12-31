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
  'template',
  'task',
  'sync',
  'gate',
  'version',
]);
assert.deepEqual(
  keys(api),
  [
    ...inventory.native,
    'checklist',
    'template',
    'templateFile',
    'templateJob',
    'taskCommand',
    'runTask',
    'compareTemplate',
    'installTemplate',
    'nextVersion',
    'checkJobs',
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
const revisions = JSON.parse(read('dev/log/issues/9/pulls/10/revisions.json'));
assert.deepEqual(keys(revisions), keys(api.profiles));
for (const language of keys(api.profiles)) {
  const { revision, files, tasks, workflows } = api.template(language);
  assert.equal(revision, revisions[language]);
  const rows = read(`dev/log/issues/9/pulls/10/${language}.tsv`)
    .trim()
    .split('\n')
    .map((line) => line.split('\t'));
  assert.deepEqual(
    files,
    rows.map(([path]) => path)
  );
  assert.ok(tasks.size && keys(workflows).length);
  for (const [path, digest, ...jobs] of rows) {
    assert.equal(sha(api.templateFile(language, path)), digest, path);
    if (path.startsWith('.github/workflows/')) {
      assert.deepEqual(workflows[path.split('/').pop()], jobs);
    }
  }
}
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
  assert.match(read(paths[0]), /\b(?:[Rr]unTask|(?:ci_)?run_task)\b/);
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
