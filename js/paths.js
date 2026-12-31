import { lstatSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
export function safePath(root, path) {
  let current = realpathSync(root);
  if (path === '.') {
    return current;
  }
  for (const part of path.split('/')) {
    if (!part || part === '.' || part === '..' || /[\\:\0\r\n]/.test(part)) {
      throw new Error(`Invalid repository path: ${path}`);
    }
    current = join(current, part);
    if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`Refusing symlink: ${path}`);
    }
  }
  return current;
}
