# Acceptance inventory for the continuation

[Issue 9](issue.json) has no sub-issues or issue comments. The [conversation](feedback.json) includes the [scope correction](https://github.com/link-foundation/ci-cd/pull/10#issuecomment-7785126475). There were no inline findings or reviews when the inventory was refreshed.

| Requirement | Acceptance evidence required |
| --- | --- |
| All ten template families, single and mixed roots, library and CLI in every language | Public entry points, configuration, policy fixtures and a native client invoking actual template behavior |
| One synchronization point, minimal workflow and configuration | One pinned action or CLI task with no local implementation, a configured task in a mixed project and a real failing case |
| Everything used by the templates, including language-specific behavior | Compare complete CI sources, not marker names. Include Swift's alternate path, helpers, local actions, hooks, workflow jobs, inline steps, dependencies, conditions, permissions and release paths |
| Common practices across languages | Map the seventeen practices to callable tasks, job definitions and diagnostic evidence. Preserve native tools, arguments, status and output |
| Migration and diagnostics | Preview, apply and drift checks, refusal on customization or unsafe paths, per-project evidence and gaps |
| Try Universal Translator and prefer the associative stack | Typed policy, Links Notation facts, recorded adapters and translation boundaries, JS parity and regeneration before Rust |
| Research and log each solution in this PR | Pinned sources, alternatives, reproducible import, tests, audit and verification in this directory |
| Correct errors, warnings, inaccurate reports and inconsistent documentation | Regression fixtures, diff review, candidate checks, CI and review follow-up |
