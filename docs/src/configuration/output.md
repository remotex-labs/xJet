# Reporters

A reporter receives the progress of a run and prints or writes the result. xJet ships four, and any module that
default-exports a reporter class can be used instead.

```bash
xjet --reporter junit --outputFile reports/junit.xml
```

| Name | Output |
| --- | --- |
| `default` | The live terminal report. |
| `json` | The whole run as one JSON document. |
| `junit` | JUnit XML, the format CI services read. |
| `teamcity` | TeamCity service messages, the format IntelliJ IDEA and TeamCity read to build a live test tree. |
| a path | A [custom reporter](#custom-reporters) module, resolved from the working directory. |

The `json` and `junit` reports go to stdout, or to [`outputFile`](file#options) when it is set.

## Default

The run opens with the xJet logo and the version, as xBuild's do.
Each suite then prints a `PASS` or `FAIL` line as soon as it finishes, followed by its [logs](../log) and a `●` block per
failed test. These are plain lines in the normal scrollback, so they reflow when the terminal is resized and stay in the
shell history after the run.

On a terminal, a small footer under the report shows what is still going:

```text
 PASS  src/math.spec.ts (9 ms)

 ⠧ src/fail.spec.ts 35 ms › broken › times out
 ⠧ src/parser.spec.ts 12 ms › parser › reads numbers

 ██████████████░░░░░░ 7/10 suites · 1 failed · 42 passed · 1.20 s
```

| Part | Content |
| --- | --- |
| Running | Each running spec file with its time and the test it is on; past six files the rest fold into `… and N more`. |
| Progress | A bar of the finished suites, red once one fails, then the failed, passed, and skipped tests and the elapsed time. |

The footer never takes over the screen or the keyboard, so it works the same in [watch mode](cli#watch-mode).
Its lines are cut to the terminal width, it redraws at once when the terminal is resized, and it is erased before the
summary prints. Pressing Ctrl+C before the end prints `Test run interrupted` and exits with code `130`.

Each failure shows the test's location on its own line, the error, a syntax-highlighted code frame of the first frame
in your code (drawn by [xMap](https://remotex-labs.github.io/xMap/), as in xBuild), and the stack. Positions are mapped through
the source maps to the TypeScript source with [xMap](https://remotex-labs.github.io/xMap/).

An error's `cause`, the causes of that cause, and the errors of an `AggregateError` follow, each as a `Caused by:` line with its own stack,
so a wrapped error keeps its root cause:

```text
    Error: Could not load the user
    ...
    Caused by: Error: connect ECONNREFUSED 127.0.0.1:5432
      at connect (src/db.ts:12:11)
```

A spec that does not build shows each esbuild error with its place and its notes, and the code frame of the first place.
[`--noStackTrace`](cli#options) leaves the stack lines out of every failure in every reporter, and keeps the message and the code frame.

The run ends with a summary:

| Line | Content |
| --- | --- |
| `Test Suites` | Failed and passed spec files. |
| `Tests` | Failed, passed, skipped, and todo tests. |
| `Time` | Wall time of the run. |
| `Snapshots` | The snapshots written, updated, removed, and [obsolete](../xjet-expect/snapshot#obsolete-snapshots), when there are any. |
| `Seed` | The shuffle seed, when the order was [randomized](cli#randomized-order). |

The last line is `Ran all test suites.`, the bail message when [`--bail`](cli#options) stopped the run early,
or `Ran the test suites that the changed files affect.` with [`--changed`](cli#changed-files).

When the output is not a TTY, such as a pipe or a CI log, there is no footer: each suite prints as it finishes, with its colors.
Colors are removed only when the `NO_COLOR` environment variable is set, wherever the output goes.
The `CI` environment variable also turns the footer off. [`--verbose`](cli#options) lists every test, not only the failures.

::: tip 🎨 Terminal output
The colors and cursor control come from [xAnsi](https://remotex-labs.github.io/xAnsi/), the remotex-labs ANSI toolkit.
:::

## JSON

`json` prints one document when the run ends. It is the [summary](#types) of the run, with each suite's `file` relative
to the project, each error as plain text with its stack and its causes, and ANSI colors stripped from the logs.
Each suite lists its `describes` with their durations, an inner block before its parent, so a slow block is easy to find.

```json
{
    "suites": [
        {
            "source": "/project/src/math.spec.ts",
            "file": "src/math.spec.ts",
            "tests": [
                { "path": [ "add" ], "name": "adds two numbers", "status": "passed", "duration": 0.4, "errors": [] }
            ],
            "describes": [
                { "path": [], "name": "add", "duration": 1.2 }
            ],
            "errors": [],
            "logs": [],
            "duration": 12.1,
            "failed": false
        }
    ],
    "tests": { "passed": 1, "failed": 0, "skipped": 0, "todo": 0 },
    "failedSuites": 0,
    "duration": 310.5,
    "bailed": false,
    "snapshots": { "written": 0, "updated": 0, "obsolete": 0, "removed": 0 }
}
```

## JUnit

`junit` writes one `testsuites` root with the totals, a `testsuite` per spec file, and a `testcase` per test.

```bash
xjet -r junit -o reports/junit.xml
```

```xml
<testsuites name="xJet" tests="3" failures="1" errors="0" skipped="1" time="0.019">
<testsuite name="src/math.spec.ts" file="src/math.spec.ts" tests="3" failures="1" errors="0" skipped="1" time="0.003">
<testcase classname="src/math.spec.ts" name="top" file="src/math.spec.ts" time="0.001" />
<testcase classname="math" name="fails" file="src/math.spec.ts" time="0.000"><failure message="..." type="xJetExpectError">...</failure></testcase>
<testcase classname="math" name="later" file="src/math.spec.ts" time="0.000"><skipped message="Skipped" /></testcase>
</testsuite>
</testsuites>
```

| Part | Content |
| --- | --- |
| `testsuite` | One per spec file, and per runner on a remote run, where the runner names the `package`. |
| `classname` | The runner and the names of the describes around the test, joined with `.`, or the file for a test outside any describe. |
| `failure` | The first line of the error as its `message`, and the full message, the code around the failing line, and the stack as its body. |
| `skipped` | On skipped tests, and on todo tests with the message `TODO`. |
| `error` | An error outside any test, such as a build error or a failing `afterAll` hook, as an extra test case named after the file, so CI shows it even when no test failed. |

The `classname` leaves the file out, since every case names it in `file`, and GitLab splits a `classname` that holds a path into packages.

## TeamCity

`teamcity` prints a [TeamCity service message](https://www.jetbrains.com/help/teamcity/service-messages.html)
for every step, as each test starts and ends, so IntelliJ IDEA and TeamCity build the test tree while the run goes on
and show the test that is running.

```bash
xjet --reporter teamcity
```

```text
##teamcity[testSuiteStarted name='src/math.spec.ts' locationHint='file:///app/src/math.spec.ts' flowId='/app/src/math.spec.ts']
##teamcity[testSuiteStarted name='math' flowId='/app/src/math.spec.ts']
##teamcity[testStarted name='adds' locationHint='file:///app/src/math.spec.ts:4' flowId='/app/src/math.spec.ts']
##teamcity[testStdOut name='adds' out='sum is 3|n' flowId='/app/src/math.spec.ts']
##teamcity[testFinished name='adds' duration='1' flowId='/app/src/math.spec.ts']
##teamcity[testSuiteFinished name='math' flowId='/app/src/math.spec.ts']
##teamcity[testSuiteFinished name='src/math.spec.ts' flowId='/app/src/math.spec.ts']
```

| Message | When |
| --- | --- |
| `testSuiteStarted` / `testSuiteFinished` | Around each spec file, with the runner in its name on a remote run, and around each describe. |
| `testStarted` | As a test starts, with a `locationHint` on the line of the test that the IDE opens. A todo or skipped test carries `metainfo` as `xjet:todo` or `xjet:skip`. |
| `testFinished` | As a test ends, with its `duration` in milliseconds. |
| `testFailed` | A failed test, with the first line of its error as the `message`, and the message, code frame, stack, and causes as the `details`. |
| `testIgnored` | A skipped test, or a todo test with the message `TODO`. |
| `testStdOut` / `testStdErr` | A log of the running test, attached to it in the tree. `warn` and `error` logs go to `testStdErr`. |
| `message` | A log outside a test, such as one from a `beforeAll` hook, as a warning for `warn` and an error for `error`. |

A failed comparison, such as `toEqual`, adds `type='comparisonFailure'` with `expected` and `actual` to `testFailed`,
so IntelliJ IDEA offers its diff viewer.
Every message carries the `flowId` of its suite, so suites that run at the same time stay apart in the tree.
An error outside any test, such as a build error, becomes a failed test named after the file.
The messages always go to stdout as they stream, so `outputFile` does not apply.

## Custom reporters

A reporter module default-exports a class. xJet constructs it with the resolved configuration and calls the methods
that it defines, and every method is optional.

```ts
// reporters/count.reporter.ts
import type { ConfigInterface, ReporterInterface, SummaryInterface, TestResultInterface } from '@remotex-labs/xjet';

export default class CountReporter implements ReporterInterface {
    private readonly failed: Array<string> = [];

    constructor(private readonly config: ConfigInterface) {}

    testEnd(source: string, test: TestResultInterface): void {
        if (test.status === 'failed') this.failed.push([ ...test.path, test.name ].join(' > '));
    }

    end(summary: SummaryInterface): void {
        console.log(`${ summary.tests.passed } passed, ${ summary.tests.failed } failed`);
        for (const name of this.failed) console.log(`  ✗ ${ name }`);
    }
}
```

```bash
xjet --reporter ./reporters/count.reporter.js
```

The path is imported as an ES module, so point it at the compiled JavaScript, or at the TypeScript file when your Node.js runs `.ts` files directly.

### Methods

| Method | Called |
| --- | --- |
| `start(sources)` | Once before the first suite, with the spec file of every suite that the run starts. With [remote runners](runners), a spec runs once on each runner, so it is listed once for each. |
| `suiteStart(source, runner)` | When a suite starts to run. |
| `describeStart(source, describe, runner)` | When a describe block starts, before its `beforeAll` hooks, with its `path`, `name`, and `location`. |
| `describeEnd(source, describe, runner)` | When a describe block ends, after its `afterAll` hooks, with its `duration` as well. An inner block ends before its parent. |
| `testStart(source, test, runner)` | When a test starts, before its hooks and logs, with its `path`, `name`, and `location`. A todo or skipped test starts too, with its `status`. |
| `testEnd(source, test, runner)` | When a test ends, with its result. |
| `log(source, entry, runner)` | For each line that a suite logs at or above the configured `logLevel`. |
| `suiteEnd(result)` | When a suite ends, with its result. |
| `end(summary)` | Once after the last suite. It may return a promise, which xJet awaits. |

`runner` is the name of the [remote runner](runners) that runs the suite, and `undefined` for a local worker.

### Types

Every type is exported from `@remotex-labs/xjet`.

| Type | Fields |
| --- | --- |
| `ReporterInterface` | The optional methods above. |
| `ReporterConstructorType` | `new (config: ConfigInterface) => ReporterInterface` |
| `TestResultInterface` | `path` (the describe names), `name`, `status` (`TestStatusType`: `passed`, `failed`, `skipped`, `todo`), `duration`, `errors`, `location` |
| `TestStartInterface` | `path`, `name`, `location`, and `status` (`skipped` or `todo`) for a test that will not run |
| `DescribeResultType` | `path` (the describes around it), `name`, `duration`, `location` |
| `SuiteResultInterface` | `source`, `runner`, `tests`, `describes`, `errors` (outside any test), `logs`, `duration`, `failed` |
| `LogEntryInterface` | `level` (`LogLevelType`), `message`, `path`, `location` |
| `SummaryInterface` | `suites`, `tests` (count per status), `failedSuites`, `duration`, `seed`, `bailed`, `snapshots` (`written`, `updated`, `obsolete`, `removed`) |
| `ResolvedErrorInterface` | `name`, `message`, `frames` (mapped to the source), `expected` and `actual` for a failed comparison, `causes` (each resolved the same way) |
| `FrameInterface` | `fn`, `file`, `line`, `column` |

## See also

- [CLI Options](cli)
- [Configuration File](file)
- [Log](../log)
- [Coverage](coverage)
