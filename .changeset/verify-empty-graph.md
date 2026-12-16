---
'@link-foundation/ci-cd': patch
---

When GitHub forbids a dependency comparison, verify that the base lockfile is readable and the graph is empty before warning on pull requests. Require an indexed dependency graph on the default branch.
