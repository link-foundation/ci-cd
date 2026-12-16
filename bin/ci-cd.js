#!/usr/bin/env node
import { parseArgs } from 'node:util';
import * as ci from '../js/index.js';

const help = `ci-cd <command> [--root DIR]
  discover                          list language roots
  doctor [--json | --lino] [--strict]  show current capabilities and gaps
  migrate --ref SHA [--apply | --check]  preview, install or check workflow
  plan | run [--project ID] [--changed PATH]...    inspect or run configured checks
  deliver                           preflight, check and publish/deploy on a default-branch push
  policy NAME A B C                 evaluate pipelineStatus, versionBump, changeScope or releaseDecision`;
function policy(args) {
  const [name, ...inputs] = args;
  if (
    ![
      'pipelineStatus',
      'versionBump',
      'changeScope',
      'releaseDecision',
    ].includes(name) ||
    inputs.length !== 3 ||
    !inputs.every(
      (v) => /^(0|[1-9]\d{0,9})$/.test(v) && Number(v) <= 2147483647
    )
  ) {
    throw new Error('Expected policy name and three nonnegative 32-bit counts');
  }
  return ci[name](...inputs.map(Number));
}

function doctor(root, options) {
  const report = ci.diagnose(root);
  if (report.errors.length || (options.strict && report.missing.length)) {
    process.exitCode = 1;
  }
  if (options.lino) {
    return ci.links(report);
  }
  return options.json ? report : ci.checklist(report);
}
function validateOptions(command, options) {
  const flags = new Map([
    ['migrate', ['ref', 'apply', 'check']],
    ['doctor', ['json', 'lino', 'strict']],
    ['run', ['project', 'changed']],
    ['plan', ['project', 'changed']],
  ]);
  const allowed = ['root', ...(flags.get(command) ?? [])];
  if (
    Object.keys(options).some((name) => !allowed.includes(name)) ||
    (options.lino && options.json)
  ) {
    throw new Error(help);
  }
}
function main() {
  const {
    positionals: [command, ...args],
    values: options,
  } = parseArgs({
    allowPositionals: true,
    options: {
      root: { type: 'string' },
      project: { type: 'string' },
      ref: { type: 'string' },
      changed: { type: 'string', multiple: true },
      ...Object.fromEntries(
        ['json', 'lino', 'strict', 'apply', 'check', 'help'].map((flag) => [
          flag,
          { type: 'boolean' },
        ])
      ),
    },
  });
  if (options.help || !command) {
    return help;
  }
  validateOptions(command, options);
  if (command === 'policy') {
    return policy(args);
  }
  if (args.length) {
    throw new Error(help);
  }
  const { root } = options;
  switch (command) {
    case 'discover':
      return ci.discover(root);
    case 'doctor': {
      return doctor(root, options);
    }
    case 'migrate': {
      if (options.check && options.apply) {
        throw new Error('Choose --check or --apply');
      }
      const changes = ci.migrate(root, options);
      if (options.check && changes.length) {
        process.exitCode = 1;
      }
      return changes;
    }
    case 'plan':
      return ci.plan(root, options);
    case 'run':
      return { completed: ci.run(root, options) };
    case 'deliver':
      return { delivered: ci.deliver(root) };
    default:
      throw new Error(help);
  }
}
try {
  const result = main();
  console.log(
    typeof result === 'string' ? result : JSON.stringify(result, null, 2)
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
