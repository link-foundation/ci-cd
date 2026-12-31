#!/usr/bin/env node
import { parseArgs } from 'node:util';
import * as ci from '../js/index.js';

const help = `ci-cd <command> [--root DIR]
  gate [JOB...]                      check NEEDS_JSON, requiring named jobs to succeed
  version X.Y.Z BUMP...              compute the highest patch, minor or major bump
  template LANGUAGE [--file PATH | --workflow FILE --job ID]   inspect tasks, source or a job
  sync LANGUAGE [--group scripts|checks|workflows|actions|all] [--apply | --check]   compare or install template files
  task LANGUAGE NAME [-- ARGS...]    run a packaged template program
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
    ['template', ['file', 'workflow', 'job']],
    ['sync', ['group', 'apply', 'check']],
    ['task', ['argv']],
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
function templates(command, args, options) {
  const [language, name, ...rest] = args;
  if (command === 'task') {
    if (!name || (options.argv !== undefined && rest.length)) {
      throw new Error(help);
    }
    const inputs = options.argv === undefined ? rest : JSON.parse(options.argv);
    process.exitCode = ci.runTask(options.root ?? '.', language, name, inputs);
    return undefined;
  }
  if (args.length !== 1) {
    throw new Error(help);
  }
  if (command === 'sync') {
    return sync(language, options);
  }
  return inspect(language, options);
}

function sync(language, options) {
  if (options.apply && options.check) {
    throw new Error('Choose --check or --apply');
  }
  const operation = options.apply ? ci.installTemplate : ci.compareTemplate;
  const report = operation(options.root ?? '.', language, {
    group: options.group ?? 'scripts',
  });
  if (options.check && report.some((row) => row.status !== 'matched')) {
    process.exitCode = 1;
  }
  return report;
}

function inspect(language, options) {
  if (options.workflow !== undefined || options.job !== undefined) {
    if (!options.workflow || !options.job || options.file !== undefined) {
      throw new Error(help);
    }
    return ci.templateJob(language, options.workflow, options.job);
  }
  if (options.file !== undefined) {
    process.stdout.write(ci.templateFile(language, options.file));
    return undefined;
  }
  return ci.template(language);
}
function dispatch(command, args, options) {
  if (command === 'gate') {
    const result = ci.checkJobs(
      JSON.parse(process.env.NEEDS_JSON ?? 'null'),
      args
    );
    if (!result.ok) {
      process.exitCode = 1;
    }
    return result;
  }
  if (command === 'version') {
    return ci.nextVersion(args[0], args.slice(1));
  }
  if (['template', 'task', 'sync'].includes(command)) {
    return templates(command, args, options);
  }
  if (command === 'policy') {
    return policy(args);
  }
  if (args.length) {
    throw new Error(help);
  }
  return repository(command, options);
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
      file: { type: 'string' },
      workflow: { type: 'string' },
      job: { type: 'string' },
      group: { type: 'string' },
      argv: { type: 'string' },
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
  return dispatch(command, args, options);
}
function repository(command, options) {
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
  if (result !== undefined) {
    console.log(
      typeof result === 'string' ? result : JSON.stringify(result, null, 2)
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
