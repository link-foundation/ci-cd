import { spawnSync, execFileSync } from 'node:child_process';
import { plan, configure, safePath, configPath } from './projects.js';
import { pipelineStatus, releaseDecision } from './policy.js';

export function execute(root, commands) {
  for (const { argv, path, project, stage } of commands) {
    const [command, ...args] = argv;
    const result = spawnSync(command, args, {
      cwd: safePath(root, path),
      stdio: 'inherit',
      shell: false,
    });
    if (result.error || result.status !== 0) {
      throw new Error(
        `${project} ${stage} failed: ${result.error?.message ?? result.signal ?? result.status}`
      );
    }
  }
  return commands.length;
}

export function run(root = '.', options = {}) {
  return execute(root, plan(root, options));
}

function verifyRevision(root, sha) {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  if (head !== sha) {
    throw new Error('Delivery revision mismatch');
  }
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('ls-files', '--error-unmatch', '--', configPath);
  if (git('status', '--porcelain', '--untracked-files=no')) {
    throw new Error('Tracked files changed since checkout');
  }
}

export function deliveryPlan(root, env = process.env) {
  const {
    GITHUB_EVENT_NAME: event,
    GITHUB_REF: ref,
    GITHUB_SHA: sha,
    CI_CD_DEFAULT_BRANCH: branch,
  } = env;
  if (
    event !== 'push' ||
    !branch ||
    ref !== `refs/heads/${branch}` ||
    !/^[a-f0-9]{40}$/.test(sha)
  ) {
    throw new Error(
      'Delivery requires a push to the configured default branch'
    );
  }
  verifyRevision(root, sha);
  const projects = configure(root).filter(
    ({ steps }) => steps.publish?.length || steps.deploy?.length
  );
  if (
    !projects.length ||
    projects.some(({ steps }) => !steps.preflight?.length)
  ) {
    throw new Error('Configure preflight and publish or deploy steps');
  }
  const commands = (stage) =>
    projects.flatMap(({ id, path, steps }) =>
      (steps[stage] ?? []).map((argv) => ({ project: id, path, stage, argv }))
    );
  return {
    preflight: commands('preflight'),
    checks: plan(root),
    writes: [...commands('publish'), ...commands('deploy')],
  };
}

export function deliver(root = '.') {
  const { preflight, checks, writes } = deliveryPlan(root);
  execute(root, preflight);
  const passed = execute(root, checks);
  if (!releaseDecision(1, writes.length, pipelineStatus(0, 0, passed))) {
    throw new Error('Release blocked');
  }
  verifyRevision(root, process.env.GITHUB_SHA);
  return execute(root, writes);
}
