# Running template tasks

Use the [pipeline guide](pipeline.md) to install the CLI and select projects. From a source checkout use `node bin/ci-cd.js` wherever the examples use `ci-cd`. The [source inventory](../dev/log/issues/9/pulls/10/README.md) identifies the ten revisions packaged with this version. Discovery and source inspection work offline.

## Replace one script

For a Java project with sources in `api`, choose the family, task and literal arguments. Inspect the source to see flags, environment variables, external tools and defaults.

```sh
ci-cd template java
ci-cd template java --file scripts/check-file-size.mjs
ci-cd task java size --root api -- --max-lines 1000
```

The same check after checkout and toolchain setup can be one action step. Use a full reviewed commit SHA in place of `REVIEWED_SHA`.

```yaml
- uses: link-foundation/ci-cd@REVIEWED_SHA
  with:
    language: java
    task: size
    root: api
    arguments: '["--max-lines","1000"]'
```

For multiple checks in a job, use the action without inputs and put the choices in `ci-cd.json`. Each `@template` command uses the project's language and working directory. This example adds the size checks and retains the default build and test commands.

```json
{
  "projects": [
    {
      "path": "api",
      "language": "java",
      "steps": { "lint": [["@template", "size", "--max-lines", "1000"]] }
    },
    {
      "path": "web",
      "language": "js",
      "steps": { "docs": [["@template", "size"]] }
    }
  ]
}
```

`plan` resolves task names before execution. The JS size check uses Git's tracked files from the repository root. Each other tool retains its template's rules for file selection, source types and thresholds. Swift also checks formatting. Kotlin uses the `files` subcommand. Rust's size scanner uses `rust-script`.

## Call from code

```js
import {
  template,
  templateFile,
  templateJob,
  taskCommand,
  runTask,
  compareTemplate,
  installTemplate,
  checkJobs,
  nextVersion,
} from '@link-foundation/ci-cd/pipeline';

console.log(template('js').tasks);
console.log(templateFile('js', 'scripts/check-changesets.mjs'));
console.log(templateJob('js', 'release.yml', 'lint').steps);
console.log(taskCommand('java', 'size', ['--max-lines', '1000']));
process.exitCode = runTask('api', 'java', 'size', ['--max-lines', '1000']);
console.log(checkJobs({ test: { result: 'success' } }, ['test']));
console.log(nextVersion('1.2.3', ['patch', 'minor']));

const options = { group: 'scripts' };
const files = compareTemplate('api', 'java', options);
if (files.every((file) => file.status === 'missing')) {
  installTemplate('api', 'java', options);
}
```

The [native examples](../examples/template-clients/) are compiled or run directly in the parity suite. Task methods take a project directory, a family-specific name and optional literal arguments. The C header takes an explicit argument count and array. The general [native clients](pipeline.md#library-and-native-clients) also accept every command shown here, including cross-language calls.

| Family                  | Example library call                                              | Another task to inspect      |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------- |
| JavaScript / TypeScript | `runTask('.', 'js', 'check-changesets')`                          | `preflight-credentials`      |
| Rust                    | `ci_cd::run_task(".", "check-required-docs", &["--list".into()])` | `check-cargo-lock`           |
| Python                  | `run_task(".", "size")`                                           | `check-dist-size`            |
| Go                      | `cicd.RunTask(".", "size")`                                       | `verify-module-availability` |
| Java                    | `CiCd.runTask(".", "size")`                                       | `audit-maven-plugins`        |
| Kotlin                  | `CiCd.runTask(".", "size")`                                       | `dependabot-health`          |
| C#                      | `CiCd.RunTask(".", "size")`                                       | `validate-nuget-package`     |
| C and C++               | `ci_run_task(".", "size", 0, NULL)`                               | `check-vcpkg-port`           |
| PHP                     | `LinkFoundation\CiCd\runTask('.', 'size')`                        | `wait-for-packagist`         |
| Swift                   | `try CiCd.runTask(".", "size")`                                   | `scope`                      |

The engine runs a program with inherited streams, environment and exit status. Pass arguments after `--` or use `--argv` with a JSON string array. Output files such as `GITHUB_OUTPUT` work as in the upstream script. The composite action exposes named outputs as JSON. For example, give the JS `check-changesets` step the ID `changes` and read `fromJSON(steps.changes.outputs.results).changeset_count` in a subsequent Actions expression. If the producer can be skipped, use `fromJSON(steps.changes.outputs.results || '{}').changeset_count` and require a numeric count whenever the check should run. Actions may evaluate a step's environment even when the step is skipped. Set `CI_SCRIPTS_DEBUG=1` to trace the selected family, revision and task. The dispatcher omits argument values from that trace.

Install the consumer's tooling and script dependencies first. The action installs Node 24 and its own locked engine dependencies. A task can additionally require Bash, Bun, PHP, Python, rust-script, Git history, GitHub CLI, a package's development dependencies or its native toolchain. Use `template` to see interpreter vectors and the original job for setup. Some Node programs require `import.meta.main`.

Use an isolated checkout with one task at a time. For repository-relative imports the engine temporarily adds missing script files, refuses conflicting files or symlinks and removes unchanged additions on return. Size scans and the JS changeset reader run from a temporary installation so they cannot count those additions. The PHP scanner uses the consumer working directory for project discovery. The Go scanner runs on Node with built-in modules. JS release tasks follow the workflow's Node runtime.

The Go, Python and C++ `version-and-commit` tasks run from a temporary directory outside the Git checkout to keep helper files out of release commits. Set `TMPDIR` outside the checkout for these tasks. Python's version writer and `bump-version` read the consumer manifest from the working directory and use the packaged bump helper.

**Direct tasks have the authority of their process.** Some modify files, create commits, push or publish. Run trusted selections only. Keep untrusted inputs out of task names, commands and privileged contexts. Retain the caller's checks, conditions, permissions, runner selection, environments and writer concurrency. Use [guarded delivery](pipeline.md#configure-commands) for configured publication. A direct task does not apply those delivery guards.

## Inspect and synchronize

```sh
ci-cd template js --workflow release.yml --job lint
ci-cd template js --file .github/workflows/release.yml
ci-cd sync go --group scripts --root api
ci-cd sync go --group scripts --root api --apply
ci-cd sync go --group scripts --root api --check
```

`templateJob` returns the complete job, including steps and conditions. Retrieve the whole workflow for triggers, global environment and permissions. GitHub evaluates Actions expressions and runs inline steps. The CLI does not interpolate workflow expressions locally.

`sync` reports matched, missing and different files. Review before applying. Application is add-only and refuses a differing destination before writing. Check mode exits 1 on drift. Choose `scripts` (CLI and installer default), `checks`, `workflows`, `actions` or `all` (comparison API default). Full sync includes hooks and tool configuration. Consumer manifests, Swift's version and upstream release fragments are inspection-only. Review workflows, including any writer jobs and external action references, before committing. Use [migration](pipeline.md#migrate-and-synchronize) for the short managed workflow and future pin changes.

## Reuse pipeline checks

Use `checks` to inspect and install the pipeline tests and fixtures kept outside the script trees. This includes the JavaScript-first examples and the Kotlin reporter. Use `scripts` for the tests that already live beside their scripts. Some checks read the project's own build definitions, workflows or examples. Review these inputs before adopting a whole suite.

```sh
ci-cd sync kotlin --group checks --root mobile
ci-cd task java test-file-size --root api
ci-cd task rust test-extract-artifacts --root backend
```

These Java and Rust tasks use Node and Python 3 respectively. C# also exposes `verify-locked-audit` and `verify-local-package` for projects with the template's .NET layout. The C# workflow linter stages its actionlint configuration and both integration probes. The Rust `test-scripts` task stages its experiment files and action sources. As with the original workflows, install the required tools and dependencies first.

For the Rust template's `run-javascript-first` and `run-javascript-first-auto`, use a clean Git checkout with `TMPDIR` outside it. The dispatcher runs these programs from a separate installation so their final Git check still catches output left by a caller's commands. Supply your actual JavaScript checks, inventory and translation commands as described in the [gate guide](javascript-first.md).

## Share a job gate and compute a version

```sh
NEEDS_JSON='{"test":{"result":"success"},"docs":{"result":"skipped"}}' ci-cd gate test
ci-cd version 1.2.3 patch minor
```

Pass `toJSON(needs)` through the `NEEDS_JSON` environment variable in an Actions job that runs even on failure. Every named job must succeed. Any failed, unknown or cancelled result fails the gate. Optional skips are allowed when at least one job succeeds. The report excludes job outputs. The version command prints `1.3.0` for this example and accepts stable versions and one or more patch, minor or major changes. Use a family's own release tasks for registry checks and project-specific version files.
