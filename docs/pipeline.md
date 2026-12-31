# Using the shared pipeline

Run commands from this checkout after `npm ci`. The npm package exposes the same API as `@link-foundation/ci-cd` and the executable as `ci-cd`. Use the source checkout until a release is published. The shared engine requires Node 20 or newer. This repository develops and tests with Node 24 and npm 10.9 or newer.

See [template tasks](template-tasks.md) for replacing individual scripts, looking up job definitions, checking drift and running the family-specific library examples.

## Inspect without running project code

```sh
node bin/ci-cd.js discover --root ../project
node bin/ci-cd.js doctor --root ../project
node bin/ci-cd.js doctor --root ../project --json
node bin/ci-cd.js doctor --root ../project --lino
node bin/ci-cd.js plan --root ../project
```

Discovery uses the explicit project list when present. Otherwise it walks real directories, matching the [catalog](../js/catalog.js) at any depth, ignoring hidden, dependency, example and build trees. An outer manifest owns nested projects in the same language by default. List each separately to test independent packages or to handle source-only roots. A Kotlin Gradle DSL file selects Kotlin. Override this for Java projects using that DSL. A tooling package beside a native package can match two profiles.

The checklist lists every configured project with its corresponding template and enabled stages. It also shows repository-wide evidence from parsed workflow commands, job dependencies, permissions, runner labels, timeouts, trigger settings and files. A checked box means evidence was found in at least one place. Inspect the reported paths for coverage. For example, an audit job might run only on a schedule. Static inspection cannot prove job success, registry access or effective branch protections. Missing optional features such as containers are visible too. Use `--strict` to fail on any gap. Exit codes are 0 for success, 1 for diagnostic errors, strict gaps or synchronization drift, and 2 for invalid input or command failures. The CLI writes errors to stderr. Pipeline subprocesses inherit all streams.

For task evidence, put a literal `ci-cd task FAMILY NAME` or `node bin/ci-cd.js task FAMILY NAME` on its own line, or use the pinned action. Inspecting a job with `ci-cd template` does not execute it. The checklist ignores jobs and steps with a constant false condition. It checks literal runner labels and simple matrix references including `include` entries. Dynamic labels and `-latest` aliases cannot establish a runner pin. The scanner does not evaluate shell scripts or GitHub expressions.

The checklist also recognizes template entry points such as Go's `gofmt`, Java's `spotless:check`, Swift's `check_swift.py` and Kotlin's `ci.py files`. For a root `npm test` step it inspects the test script in `package.json`. For Kotlin's `quality.py fast` it reads the Gradle task list or the referenced workflow input default. Callers can override that default.

## Migrate and synchronize

Choose an immutable **ci-cd repository** commit that contains the action. From this checkout, preview the diff, inspect the commands, then apply and verify it locally.

```sh
ref=$(git rev-parse HEAD)
node bin/ci-cd.js migrate --root ../project --ref "$ref"
node bin/ci-cd.js migrate --root ../project --ref "$ref" --apply
node bin/ci-cd.js migrate --root ../project --ref "$ref" --check
```

Commit the resulting `ci-cd.json` and `.github/workflows/ci-cd.yml` to the consumer's PR. The action must be accessible to GitHub at that SHA. The generated job checks out the event revision with read permissions and calls the [composite action](../action.yml). The action installs its own locked runtime, then runs the caller's configuration. No package publication is needed. Rerun migration with a newer SHA to update the managed workflow. Existing configuration and other workflows stay intact. A customized managed file causes refusal. Keep intentional customizations in a separate caller or maintain the pin yourself.

For an existing template, retain its toolchain setup, credential scopes, required checks and specialized jobs. Replace common check steps with the action after confirming equivalent coverage. The action supplies Node. Install the project's other runtimes and tools before invoking it when the runner image lacks the required versions. An existing job can call the action directly after checkout and setup. Configure the full SHA in place of `REVIEWED_SHA`.

```yaml
- uses: link-foundation/ci-cd@REVIEWED_SHA
```

This migration adds read-only CI. Delivery is an explicit trusted workflow decision. The [JavaScript-first procedure](javascript-first.md) applies when adopting the Rust template with a JavaScript counterpart. In that case put the action inside the gated job using the prerequisite's tested SHA. The generic workflow cannot supply your project-specific parity proofs. This repository's [native workflow](../.github/workflows/native.yml) shows how to integrate them.

## Configure commands

Try the [mixed pipeline example](../examples/mixed-pipeline.mjs) with `node examples/mixed-pipeline.mjs` from this checkout on Linux. It creates a temporary Go API and JavaScript UI, applies a migration, checks it through Python and PHP and runs both test suites offline. Install Go, Node, npm, Python 3 and PHP first.

A single-language project can use one entry with path `.`. A mixed repository can use both root and nested projects. For example, a Go module and a Python package can share one workflow.

```json
{
  "projects": [
    { "language": "go", "path": "go" },
    {
      "language": "python",
      "path": "packages/api",
      "steps": {
        "lint": [["ruff", "check", "."]],
        "test": [["python", "-m", "pytest", "-q"]]
      }
    }
  ]
}
```

The keys are `js`, `python`, `rust`, `go`, `csharp`, `java`, `cpp`, `php`, `swift` and `kotlin`. TypeScript uses `js`. C and CMake use `cpp`. Review the default package manager and toolchain against each manifest. Each array replaces the named stage. Use an empty array to disable an optional stage, or `"inherit": false` for fully custom steps. Every project needs a test. Paths use forward slashes relative to the repository. Symlinks and parent traversals in configured directories or migration destinations are rejected.

Checks run in project order. Within each project the order is install, format, lint, secrets, audit, docs, test, build and package. Each command is an argument vector executed in that directory without a shell. The first failure stops the run. Only execute trusted configuration locally. Run contributor code in isolated read-only pull request jobs.

```sh
node bin/ci-cd.js plan --project go:go
node bin/ci-cd.js plan --changed go/pkg/example.go --changed README.md
node bin/ci-cd.js run --project go:go
```

Pass a complete change set, including both sides of renames. Shared code triggers every project. A nested change selects its owners, including a root project. Markdown and root docs changes select install and docs where configured. Omit the filter when history is uncertain or projects depend on each other. Generated workflows run all checks. This repository's [configuration](../ci-cd.json) demonstrates custom checks across all ten languages.

For delivery, configure `preflight` plus `publish`, `deploy` or both as command arrays. Run `ci-cd deliver` only from a protected writer job on a default-branch push. Set `CI_CD_DEFAULT_BRANCH` from repository metadata. Serialize writers without cancellation and scope credentials to the required operations. The tool checks the push ref, HEAD and tracked tree, requires a tracked config, runs all credential preflights, tests the full pipeline, rechecks the revision, then publishes before deploying. Delivery runs whenever explicitly called with those conditions. Use the template's release-needed and versioning guards to decide when to call it. Publication commands must handle retries and already-published versions. The runner does not roll back external writes.

## Library and native clients

```js
import { diagnose, plan, pipelineStatus } from '@link-foundation/ci-cd';
const { projects, missing } = diagnose('.');
console.log(projects, missing, plan('.'));
console.log(pipelineStatus(0, 0, 4));
```

The [type declarations](../js/index.d.ts) describe the public API. The package root also exports the original example functions. The `/pipeline` subpath exposes only CI/CD operations.

Each native library exports the four policy functions, a task method for its own family and a client accepting CLI arguments for every family. Policy functions and `policy` commands execute locally without Node. Use nonnegative signed 32-bit integers. The policy command prints the numeric decision and exits successfully for valid input.

| Policy          | Argument order                | Decision                                                          |
| --------------- | ----------------------------- | ----------------------------------------------------------------- |
| pipelineStatus  | failed, pending, passed       | 1 failure, 2 pending, 0 passed, 3 no results, in precedence order |
| changeScope     | shared, local, docs           | 2 full, 1 docs, 0 none                                            |
| versionBump     | major, minor, patch counts    | 3 major, 2 minor, 1 patch, 0 none                                 |
| releaseDecision | trusted flag, changes, status | 1 only for flag 1 with changes and passing status                 |

Repository commands call the shared Node engine through the installed `ci-cd` executable or the absolute JavaScript path in `CI_CD_ENGINE`. Name local binaries differently from `ci-cd` to avoid recursion. Library clients inherit streams and return process status. Invalid arguments may throw in library calls. The CLIs report them with status 2.

```sh
export CI_CD_ENGINE="$PWD/bin/ci-cd.js"
python3 python/ci_cd.py policy versionBump 0 1 4
php php/CiCd.php doctor --json
cargo run --locked -j 1 --manifest-path rust/Cargo.toml -- plan
```

| Language      | Library entry             | CLI from repository root                                                       |
| ------------- | ------------------------- | ------------------------------------------------------------------------------ |
| JS/TS         | `run(root, options)`      | `node bin/ci-cd.js`                                                            |
| Rust          | `ci_cd::run`              | `cargo run --locked -j 1 --manifest-path rust/Cargo.toml --`                   |
| Go            | `cicd.Run`                | Build with `(cd go && go build -o ../ci-cd-go ./cmd/ci-cd)`, then `./ci-cd-go` |
| Python        | `python.ci_cd.run`        | `python3 python/ci_cd.py`                                                      |
| PHP           | `LinkFoundation\CiCd\run` | `php php/CiCd.php`                                                             |
| C/C++ (POSIX) | `ci_run` in `cpp/ci_cd.h` | `cc cpp/main.c -o ci-cd-c` then `./ci-cd-c`                                    |
| C#            | `CiCd.Run`                | `dotnet run --project csharp --` with .NET 10                                  |
| Java          | `CiCd.run`                | `javac java/*.java` then `java -cp java CiCd` with JDK 17+                     |
| Kotlin        | `CiCd.run`                | `kotlinc kotlin/*.kt -d out` then `kotlin -cp out CiCdKt`                      |
| Swift         | `CiCd.run`                | `swiftc swift/*.swift -o ci-cd-swift` then `./ci-cd-swift`                     |

## Changing the policy

Draft and validate native JavaScript first. Run `node --test tests/pipeline.test.js tests/template-tasks.test.js` and `node parity/test.mjs js`. Regenerate with `node parity/generate.mjs`, inspect the typed IR, Links Notation signatures, pins, refusal reasons and target diff. Run `node parity/check.mjs` and `node parity/generate.mjs --check` before `node bin/ci-cd.js run`. The latter builds and exercises all clients sequentially. Use the same toolchains as the Ubuntu 24.04 runner. No registry writes are needed.
