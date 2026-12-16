import { mkdirSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  configure,
  configPath,
  workflowPath,
  read,
  safePath,
} from './projects.js';

export function renderWorkflow(ref) {
  if (typeof ref !== 'string' || !/^[0-9a-f]{40}$/.test(ref)) {
    throw new Error('Specify --ref with the full ci-cd commit SHA');
  }
  return `name: Shared pipeline
on: [pull_request, push]
permissions:
  contents: read
jobs:
  checks:
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    concurrency:
      group: checks-${'${{ github.workflow }}'}-${'${{ github.event.pull_request.number || github.sha }}'}
      cancel-in-progress: ${"${{ github.event_name == 'pull_request' }}"}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: link-foundation/ci-cd@${ref}
`;
}

function replaceManaged(path, content) {
  const temp = `${path}.${randomUUID()}`;
  writeFileSync(temp, content, { flag: 'wx' });
  try {
    renameSync(temp, path);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
}

export function migrate(root = '.', { ref, apply = false } = {}) {
  const workflow = renderWorkflow(ref);
  const projects = configure(root).map(({ language, path }) => ({
    language,
    path,
  }));
  const config =
    read(root, configPath) ?? `${JSON.stringify({ projects }, null, 2)}\n`;
  const previous = read(root, workflowPath);
  const oldRef = previous?.match(/link-foundation\/ci-cd@([a-f0-9]{40})/)?.[1];
  if (
    previous !== undefined &&
    (!oldRef || previous !== renderWorkflow(oldRef))
  ) {
    throw new Error(`Refusing to overwrite customized ${workflowPath}`);
  }
  const changes = [];
  for (const [path, content] of [
    [configPath, config],
    [workflowPath, workflow],
  ]) {
    const current = read(root, path);
    if (current === content) {
      continue;
    }
    const action = current === undefined ? 'create' : 'update';
    changes.push({ action, path, content });
    if (apply) {
      const file = safePath(root, path);
      mkdirSync(dirname(file), { recursive: true });
      if (action === 'create') {
        writeFileSync(file, content, { flag: 'wx' });
      } else {
        replaceManaged(file, content);
      }
    }
  }
  return changes;
}
