---
'@link-foundation/ci-cd': minor
---

Ship the ci-cd library and CLI, shared policy and native language bindings, repository checks, migration and configurable pipelines for all ten templates.

Run pinned template tasks through library methods, CLI arguments, pipeline configuration or a single action step. Inspect complete jobs, compare and install CI files, aggregate job results and calculate stable release versions.

Synchronize pipeline tests and fixtures with `sync --group checks`. Run the Rust template’s JavaScript prerequisites outside the checkout so they can detect unexpected changes.

When GitHub forbids a dependency comparison, verify that the base lockfile is readable and the graph is empty before warning on pull requests. Require an indexed dependency graph on the default branch.

Refresh the audited dependencies for the CLI, desktop example and artifact action. Preserve file and symlink discovery through the maintained glob implementation.
