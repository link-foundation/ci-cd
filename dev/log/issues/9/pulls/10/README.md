# Issue 9 • PR 10 • Shared template case study

## Starting evidence

The [issue snapshot](issue.json) requests a common library and CLI, migration, diagnostics, synchronization and an evidence-backed plan. At discovery the issue comments, GitHub sub-issues, PR conversation, inline comments and reviews were all empty. The [prepared draft](draft.json) pointed to 314e8c3 on top of 8327882. That tree contained a JavaScript template, arithmetic library, example CLI, publishing scripts and a mixed-language gate example. It had no cross-template product API.

The [template inventory](templates.json) records the recursive Git tree SHA, top-level paths, workflow paths and number of entries under scripts for each repository. To reproduce, request `repos/link-foundation/{language}-ai-driven-development-pipeline-template/git/trees/{sha}?recursive=1` through the GitHub API. For each SHA also query the non-recursive tree to avoid conflating vendored files, examples and production manifests. The template adoption test replays those names in temporary repositories.

| Template | Workflows | Entries under scripts | Evidence affecting selection               |
| -------- | --------: | --------------------: | ------------------------------------------ |
| js       |         9 |                    81 | npm lock and Deno config coexist           |
| rust     |         9 |                    67 | Cargo and Python tooling coexist           |
| python   |         8 |                    36 | pyproject and uv lock                      |
| go       |         4 |                    23 | go.mod                                     |
| csharp   |         6 |                    83 | solution, Bun helpers and Python tooling   |
| java     |         4 |                    17 | Maven project and wrapper                  |
| cpp      |         7 |                    83 | CMake, npm helpers and Conan               |
| php      |         7 |                    47 | Composer manifest, lock and PHPUnit        |
| swift    |         5 |                     0 | Package.swift and dedicated workflow names |
| kotlin   |         3 |                     7 | Gradle Kotlin DSL and wrapper              |

These ten snapshots contain 62 workflow files and 444 script-tree entries. The counts measure maintenance surface, including directories. They cannot establish duplicated lines. Eight templates use release.yml. Swift separates checking, tagging and release, and Kotlin uses ci.yml. A workflow-name-only detector would miss both. C# and C++ include JavaScript tooling. A first-manifest-wins detector would miss native work. The resolution is an explicit ordered project list, manifest discovery for initial configuration and stage overrides for toolchain differences.

## Sources and design choices

- [Hive Mind practices at the surveyed revision](https://github.com/link-assistant/hive-mind/blob/2f7deded1b9b17c4f6cf784b87c92b9ffc93a3e1/docs/CI-CD-BEST-PRACTICES.md) supplies the ten-family mapping, including TS and CMake. The checklist covers change selection, size, formatting, static checks, job order, versioning, PR checks, hooks, releases, concurrency, secrets, docs, containers, workflow lint, audit, credentials and recovery. Static indicators warrant review. A PR trigger alone cannot certify a fresh merge, and a container command cannot certify native architecture coverage.
- The issue's singular link-notation URL returned HTTP 404. [Links Notation](https://github.com/link-foundation/links-notation/tree/3fd40eaeab06f89feb67cb2def05e7a826789caf) has the matching ten language roots and differential fixtures. [PR 378](https://github.com/link-foundation/links-notation/pull/378) documents parser divergence across clients. This motivated shared input/output tests including empty results, maximum integers, malformed input, missing checks and exit behavior.
- [Rust template PR 301](https://github.com/link-foundation/rust-ai-driven-development-pipeline-template/pull/301) illustrates why a passing job on another revision is insufficient. We adapted the [Rust template](https://github.com/link-foundation/rust-ai-driven-development-pipeline-template/blob/7888b64da9b97206da6a932677133bb3efc918f1/.github/workflows/release.yml) formatting, Clippy, all-feature tests, release build and packaging checks in one gated matrix leg. The existing npm release and unrelated JavaScript jobs stay independent. No extra registry or container writer is enabled.
- [Formal AI stack](https://github.com/link-assistant/formal-ai/blob/66d3a191355464ddbeea30d83dd31191b3e81bb0/docs/associative-tech-stack.md) informed the use of links-notation for capability facts and typed signatures. YAML stays at the GitHub boundary. The CLI uses strict Node argument parsing to avoid implicit configuration from an inspected repository's environment files. This tool performs local snapshots and has no persistent database to synchronize.
- [Universal Translator](https://github.com/link-foundation/universal-translator/tree/110449b7430466d9701c3b14ba2c82ac9f2c2ceb) reads the four policy functions after removing module export modifiers. Inference produces typed integer functions. The generator checks unsupported concepts, strips empty executable entry points and adjusts library visibility and naming. The npm lock pins the translator and its dependency graph. Its optional grammar refresh script stays disabled for reproducibility. [Pins and refusal messages](../../../../../parity/pins.json) capture the actual ES module and regular-expression parser boundaries. Native adapters cover argv, streams and process status. Repository I/O uses the same Node implementation in all clients. No independent filesystem port or embedded source fallback is claimed.
- [GitHub workflow reuse](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusing-workflow-configurations) offers reusable workflows for multi-job policy and composite actions for steps. We use both. The action lets a template retain runner preparation, environments and permissions. A full-SHA pin gives a reviewable update path. [Task](https://github.com/go-task/task) can describe command sequences but does not supply these template or parity inventories. [pre-commit](https://github.com/pre-commit/pre-commit) remains useful for local hooks. [actionlint](https://github.com/rhysd/actionlint) remains the workflow validator. A second workflow parser or homegrown shell interpreter would duplicate those tools.

## Requirement, solution plan and verification

| Issue requirement                                       | Approach implemented in this PR                                                                                          | How to verify                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Multi-language layout, all supported libraries and CLIs | Keep existing JS release root, add js and nine peer directories, typed TS entry and C-compatible header                  | Run the [native matrix](../../../../../.github/workflows/native.yml) locally via the [guide](../../../../../docs/pipeline.md). Both gcc and g++ execute the fixtures. |
| Try automatic translation and synchronize logic         | Generate all nine targets from one policy through typed meta IR, pin source and adapters, compare temporary regeneration | Run `node parity/check.mjs`, `node parity/generate.mjs --check` and the [shared observations](../../../../../parity/test.mjs).                                        |
| Reduce workflow code and centralize common CI/CD        | Supply profiles, command planning, pinned action, read-only runs, preflight and gated delivery                           | Inspect [ci-cd.json](../../../../../ci-cd.json) and run the mock writer-order, checkout-drift and failed-test cases.                                                  |
| Single and mixed repositories                           | Discover root and nested manifests, allow explicit projects, scope shared and local changes                              | Replay the ten template roots and mixed tree in [pipeline tests](../../../../../tests/pipeline.test.js).                                                              |
| Migration and ongoing updates                           | Preview, exclusive creation, managed SHA update and drift check                                                          | Compare preview and apply, rerun with identical and different pins, verify custom files survive.                                                                      |
| Diagnostic checklist and associative tools              | Emit evidence paths, missing features, errors, JSON and Links Notation                                                   | Parse the facts and assert missing release and detected tests. Check strict exit behavior in every client.                                                            |
| Research, case study and alternatives                   | Store issue, draft, template observations, references and decision record here                                           | Compare the pinned trees with templates.json and the matrix above.                                                                                                    |

The tests use temporary projects and simulated delivery commands. They do not publish packages, change external templates or validate other repositories' live credentials. Adoption consists of installing the reviewed action revision and configuring the consumer's toolchain and checks.

## Follow-up investigation and scope

The [review request](https://github.com/link-foundation/ci-cd/pull/10#issuecomment-7785126475) exposed the limitation of the first experiment. Recognizing a template and scheduling its package manager still left the template owner maintaining the scripts. The [updated acceptance inventory](acceptance.md) includes this feedback. The original tree counts above remain the baseline for the discovery tests.

I refreshed the ten repositories from GitHub using [commit pins](revisions.json). The [recent JS template work](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/pull/425) and the current workflow files illustrate how quickly a path-only survey becomes stale. I read the template sources, checked command entry points and compared the current best-practice list and associative stack with the design above. The new survey counts files, excluding directories. Each linked inventory lists one path, SHA-256 of the original bytes and, for workflows, every job ID. Script files include fixtures, imports and tests. Task names include the `size` alias for each family.

| Family | Source files | Files in scripts or swift/ci | Task names | Workflows | Jobs | Local actions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [JS](js.tsv) | 249 | 88 | 60 | 9 | 51 | 6 |
| [Rust](rust.tsv) | 166 | 70 | 54 | 9 | 59 | 3 |
| [Python](python.tsv) | 125 | 38 | 37 | 8 | 36 | 2 |
| [Go](go.tsv) | 33 | 24 | 12 | 4 | 13 | 1 |
| [C#](csharp.tsv) | 116 | 82 | 27 | 6 | 24 | 2 |
| [Java](java.tsv) | 38 | 18 | 21 | 4 | 14 | 1 |
| [C++](cpp.tsv) | 123 | 86 | 42 | 7 | 35 | 0 |
| [PHP](php.tsv) | 88 | 46 | 18 | 7 | 28 | 1 |
| [Swift](swift.tsv) | 38 | 21 | 14 | 6 | 22 | 0 |
| [Kotlin](kotlin.tsv) | 31 | 11 | 9 | 4 | 20 | 1 |
| Total | 1007 | 484 | 294 | 64 | 302 | 17 |

The [importer](../../../../../scripts/import-templates.mjs) enumerates the source roots. It includes complete script and GitHub trees, hooks, CI configuration, pipeline regression fixtures and relevant build definitions. It excludes consumer source, history, application examples, toolchain binaries and dependency installations outside those trees. Upstream release state and package identity stay inspection-only. This preserves language-specific tools such as PHP's project classes, Rust's script modules, Kotlin's Gradle initialization and Swift's separate CI directory. A single generic shell script would lose these distinctions. Cloning at runtime would require network access and could change the meaning of an unchanged caller. Instead, each installed engine carries the reviewed, compressed CI sources. The package verifies the uncompressed digest at load time.

The [task guide](../../../../../docs/template-tasks.md) covers every access path. The JavaScript implementation owns selection, validation, task invocation, comparison, synchronization, diagnostics and release decisions. The nine client adapters supply family-specific methods and general argument vectors. The implementation preserves the template interpreters and GitHub's job execution model. A job definition can be inspected or installed with its workflow. Inline shell commands and GitHub expressions need the workflow context. The archive is a runtime resource and provides no evidence of native translation. The [native matrix](../../../../../.github/workflows/native.yml) verifies independent policy execution and actually invokes the clients and [library examples](../../../../../examples/template-clients/) against repositories with spaces in their paths.

### Practice-by-practice check

The following examples identify callable operations and workflow details for all seventeen practices. Use `ci-cd template FAMILY` for the full task and job indexes, `doctor` for static evidence and `sync --check` for file drift.

| Practice | Implementation and inspection point |
| --- | --- |
| Relevant changes | `plan --changed`, JS `detect-code-changes`, Swift `scope` |
| Size | All ten `size` tasks, including Kotlin `ci files` and Swift formatting |
| Formatting | Format stage, Rust `cargo fmt`, Swift `check-swift` |
| Static analysis | Lint stage, C++ `lint-cpp`, Kotlin `quality` |
| Fail-fast ordering | Ordered stages, job `needs`, `gate` with required and optional jobs |
| Changesets | JS `check-changesets`, PHP `validate-changeset`, stable `version` |
| Actual merge | PR event checkout, `simulate-fresh-merge` and Rust `fresh-merge` job |
| Pre-commit | Hook files and configuration, JS `install-git-hooks` |
| Release | Guarded `deliver`, Go `verify-module-availability`, C# `push-nuget-package` |
| Concurrency | Managed check groups and original job and workflow writer policies |
| Secrets | JS and Rust `check-secrets`, Swift `scan-secrets` |
| Documentation | Rust and JS `check-required-docs`, Python `check-links` |
| Native images | Swift `swift-images.yml` native matrix and `images`, Kotlin image jobs |
| Workflow validation | JS `check-ci-workflows`, C# `lint-workflows`, PHP `check-workflow-dependencies` |
| Dependency audits | Python `audit-dependencies`, Java `audit-maven-plugins`, Rust `dependency-policy` |
| Publishing credentials | Delivery preflights, Rust `crates-publish-preflight`, JS `release-preflight` job |
| Recovery | JS `rerun-unacquired`, Swift `recover`, C# `runner-acquisition` |

### Reproduce the audit

From the root after installing dependencies, use an empty temporary directory. The archive import does not run upstream scripts.

```sh
set -euo pipefail
trees=$(mktemp -d)
while read -r lang sha; do
  mkdir "$trees/$lang"
  gh api "repos/link-foundation/$lang-ai-driven-development-pipeline-template/tarball/$sha" |
    tar -xz --strip-components=1 -C "$trees/$lang"
done < <(jq -r 'to_entries[] | [.key,.value] | @tsv' dev/log/issues/9/pulls/10/revisions.json)
node scripts/import-templates.mjs "$trees" --check
node --test tests/pipeline.test.js tests/template-tasks.test.js
node parity/test.mjs js
node parity/check.mjs
node parity/generate.mjs --check
node bin/ci-cd.js run
```

For an intentional source update, change the pin, fetch clean trees and omit `--check` on the import. Review file and job changes, task entry points, adapters and permissions before refreshing the parity pins. The [tests](../../../../../tests/template-tasks.test.js) independently check file and job inventories, local actions and direct script calls, argument handling, real changeset outputs, file limits, refusal on conflicts, diagnostics and cleanup. The check suite reproduced three issues before correction. Optional npm stages were reported without matching scripts, full sync seeded Swift release state, and a customized unrelated helper stopped the JS changeset reader. The reader now runs from a temporary installation. Recursive size scans also use isolation to avoid counting their own temporary files.

Local validation exercised the ten catalogs from the installed npm tarball, a Java scanner from that installation, the JS checks on Node, Bun and Deno and all native clients. The GitHub action test runs the changeset reader against this checkout and checks downstream consumption of its count. These are tests of the integration and selected real tasks. The byte and job comparisons establish source coverage. They do not assert that every credentialed writer, external service or platform-specific tool has been executed. The consumer remains responsible for toolchains, secrets, trigger policy and adoption.

### Inherited audit failures

The [December 28 Security run on the base revision](https://github.com/link-foundation/ci-cd/actions/runs/52328703942) failed the graph prerequisite at log lines 2506–2507, the root audit at 3762 and the example audit at 3970. The artifact audit warned at 4180. To reproduce the dependency checks, run `npm audit --json` in the root, `examples/universal-app` and `.github/actions/artifact-transport`. Fresh audits of the first follow-up revision reported 3, 16 and 4 affected package entries respectively, including transitive dependents. The [pinned JS template](js.tsv) already uses compatible updated dependencies and a replacement for the affected artifact search module. The follow-up adopts those lock entries while preserving this repository's translator and runtime dependencies, Deno resolution, symlink settings and acceptance assertions. The archive roundtrip covers missing matrix legs, hidden files, file links and broken links. The desktop probe checks local and streamed header installation against a loopback fixture. Repeat audits with the new locks reported zero affected entries in all three trees.

### Keeping temporary helpers out of releases

The original dispatcher materialized version writers under the consumer's `scripts/`. C++ and Python require clean worktrees, and Go and Python can stage all changes. The `writer helpers` regression in `tests/template-tasks.test.js` intercepted the interpreter in an empty Git repository. Before the fix, Git reported `?? scripts/` and listed the added helpers. Now the Go, Python and C++ version writers run from an external temporary tree. The dispatcher rejects an in-checkout temporary directory for these writers. The Python adapter resolves project files from the working directory and the bump helper from the temporary installation. The mock checks Git visibility during execution, including a dry run of staging. Native tests also check the Python version edit and the C++ and Python release argument parsers without publishing.

### Hosted verification of the task interface

The [native run on 1c1ef3a](https://github.com/link-foundation/ci-cd/actions/runs/52939405426) passed the policy and client exercises in all languages. The Go job read 19 changesets and passed that count downstream at lines 1893 and 1902. The eight other legs evaluated `fromJSON` on the skipped producer's empty output at `native.yml` line 67, causing JSON reader errors at log lines 513, 719, 924, 1129, 1366, 1571, 2113 and 2318. Reproduce by running the matrix with that expression. The `empty outputs` regression in `tests/template-tasks.test.js` checks the fallback object and the mandatory numeric assertion on Go. An empty object supplies no count, so a missing output on Go still fails.

The [same revision's Security log](https://github.com/link-foundation/ci-cd/actions/runs/52939405376) confirmed the unavailable graph at 354 and the artifact dependency warnings at 3817–3826. The example audit failed on Vite, js-yaml and two tar advisories at 4055–4058, with the final status failure at 4571–4572. The updated dependencies and compatibility checks described above address these findings without changing the audit threshold.

The [runtime matrix](https://github.com/link-foundation/ci-cd/actions/runs/52939405412) also exposed a gap in local action discovery. The Linux Node job log at line 2201 reports `Missing local action ./` from the unchanged budget assertion. Reproduce with `node --test tests/ci-timeouts.test.js`. Loading the root action alongside the existing nested actions then exposed the unbudgeted install. The action now uses the repository's install retry and budget wrapper. The additional test checks the 120-second budget and its inherited Go condition. The existing 210-second job install and this step total 330 seconds, within the existing 420-second allowance.

Windows Bun crossed the 140-second warning with serial runs of 154 seconds on `1c1ef3a` and 144 seconds on [bf0e4c1](https://github.com/link-foundation/ci-cd/actions/runs/52943938410/job/163922208467). The second job logged the warning at line 2098 and completed 1,362 tests across 102 files at lines 2305–2306. The time accumulated across independent files launching CLI processes. The [pinned JS template](js.tsv) uses two Bun workers on slower macOS runners. Here the same option applies to Windows. The workflow regression in `tests/ci-timeouts.test.js` checks the two-worker limit alongside the existing suite and individual deadlines.

### Checking workflow evidence

Two additional fixtures exposed gaps in the static checklist. A literal `ci-cd task go size` went undetected, while inspecting a job named `publish` looked like a release. Disabled GitHub expressions also counted as active steps. The scanner now resolves direct tasks using the same catalog as the action, ignores inspection arguments and filters literal false conditions on jobs and steps. A runner expression also passed even when the matrix included `macos-latest`. The check now inspects the axis and additional rows and withholds credit for unresolved runner labels. Reproduce both cases with `node --test --test-name-pattern='literal CLI|runner labels' tests/template-tasks.test.js`.

Running `doctor` on the ten clean checkouts identified 16 missing observations in known workflow commands. The `actual workflow commands` regression installs all 64 pinned workflow definitions in temporary projects and checks for change selection, file size, tests, versioning and release in each family. It also checks specific evidence including Go and Java formatting, C++ secret scanning through the root npm test script, PHP link recovery, Swift release preparation and Kotlin's default Gradle checks. All 16 observations were missing before extending the command patterns and following the npm script and Gradle task settings. These fixtures only inspect the files and never execute the writers.

### Repeated Windows timing warnings

The [Bun job on 1385888](https://github.com/link-foundation/ci-cd/actions/runs/52956585927/job/163979025559) completed 1,366 tests across 102 files in 63 seconds (lines 2848–2850). The [Deno log](https://github.com/link-foundation/ci-cd/actions/runs/52956585927/job/163979025562) shows six seconds for dependency preparation at line 693, the warning at 2119 and completion in 84 seconds at 2236–2238. Change detection was still setting up Git repositories near the end of the suite. The tests use real commits and merge trees.

Run `GIT_TRACE2_EVENT="$PWD/git-events.jsonl" deno test -A --frozen tests/detect-code-changes.test.js` with a fresh trace path per revision. Counting `start` events locally showed 976 Git invocations for 64 passing tests. Supplying identity and disabling automatic maintenance only for disposable fixture commands removed 124 configuration and 160 maintenance invocations. Reading both push revisions together and reusing supplied pairs removed another 67. All 64 tests passed with 625 invocations, including the same 135 commits and 25 merges.

The Deno matrix spent two to six seconds preparing the frozen graph. The workflow adopts the [pinned JS template](js.tsv) allocation of 60 seconds for preparation and 220 seconds for tests. The combined 280 seconds, 70% warning policy, job backstop and acceptance assertions are unchanged. The regression in `tests/ci-timeouts.test.js` checks both commands.

### Checking calls outside the script trees

On `f723197`, the inventory covered the script trees but missed checks launched from other paths. For example, `csharp/scripts/lint-workflows.sh` invokes two probes using `sh experiments/...` and `rust/scripts/test-scripts.sh` uses both literal paths and a wildcard. Neither path was in the original task installation. The Rust prerequisite also checked for unexpected untracked files while the dispatcher itself was creating them.

Run `node --test --test-name-pattern='Rust prerequisites|pipeline checks invoked|stages lint probes' tests/template-tasks.test.js`. The three cases failed before correction. They check both clean and deliberately dirty Git revisions, the separate checks group, the actual script paths seen during execution and conflict handling. The Rust prerequisite now uses an external temporary directory. The two probes and their actionlint configuration, Rust script fixtures, Java recovery mocks and the JS artifact action load with their respective tasks.

The import now includes the pipeline tests under tests, experiments and examples/javascript-first used by eight families, along with the JS application build manifest for inspection. The Python and JS arithmetic tests, consumer application sources, archived application datasets and unrelated experiments stay outside the CI catalog. A consumer running a workflow that checks an application, package, documentation snapshot or other dataset provides those inputs. For instance, PHP's templates.yml tests four historical projects stored under its docs directory. Those are project inputs, separate from the current ten template revisions.

To exercise the new entry points, install the pinned Java workflows into a temporary directory, copy the corresponding pom.xml there and run each Java task whose name starts with `test-`. All seven suites passed locally with 100 cases, including the simulated release and local download retry. Running `ci-cd task rust test-extract-artifacts` in an empty temporary project passed six Python cases. The native Java and Rust jobs repeat the size suite and archive extraction checks respectively and require cleanup of the temporary files.
