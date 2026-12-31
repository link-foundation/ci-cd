import { pipelineStatus, versionBump } from './policy.js';

// Accept the result of toJSON(needs). Never print outputs (they can be secret).
export function checkJobs(needs, required = []) {
  const job = /^[A-Za-z_][A-Za-z0-9_-]*$/;
  if (
    !needs ||
    typeof needs !== 'object' ||
    Array.isArray(needs) ||
    !Object.keys(needs).length ||
    !Array.isArray(required) ||
    ![...required, ...Object.keys(needs)].every(
      (name) => typeof name === 'string' && job.test(name)
    )
  ) {
    throw new Error('Expected job IDs and a nonempty needs object');
  }
  const passed = [],
    failed = [],
    skipped = [];
  const mandatory = new Set(required);
  for (const name of new Set([...Object.keys(needs), ...mandatory])) {
    const result = Object.hasOwn(needs, name) ? needs[name]?.result : undefined;
    if (result === 'success') {
      passed.push(name);
    } else if (result === 'skipped' && !mandatory.has(name)) {
      skipped.push(name);
    } else {
      failed.push(name);
    }
  }
  return {
    passed,
    skipped,
    failed,
    ok: pipelineStatus(failed.length, 0, passed.length) === 0,
  };
}

// Stable release versions only. Use integer arithmetic even above 2^53.
export function nextVersion(current, bumps) {
  const kinds = ['patch', 'minor', 'major'];
  if (
    typeof current !== 'string' ||
    !/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(current) ||
    !Array.isArray(bumps) ||
    !bumps.length ||
    !bumps.every((kind) => kinds.includes(kind))
  ) {
    throw new Error(
      'Expected a stable x.y.z and one or more patch, minor or major changes'
    );
  }
  const counts = kinds.map(
    (kind) => bumps.filter((value) => value === kind).length
  );
  const index = 3 - versionBump(...counts.reverse());
  const parts = current.split('.');
  parts[index] = String(globalThis.BigInt(parts[index]) + 1n);
  parts.fill('0', index + 1);
  return parts.join('.');
}
