import { createHash } from 'node:crypto';

// Changesets rewrites both root version fields when it prepares a release.
// Pin every installed dependency including nested versions and integrity.
export function dependencyDigest({ packages }) {
  const dependencies = Object.entries(packages).filter(([path]) => path !== '');
  return createHash('sha256')
    .update(JSON.stringify(dependencies))
    .digest('hex');
}
