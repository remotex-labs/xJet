# Reporters

A reporter receives the progress of a run and prints or writes the result. xJet ships three, and any module that
default-exports a reporter class can be used instead.

```bash
xjet --reporter junit --outputFile reports/junit.xml
```

| Name | Output |
| --- | --- |
| `default` | The live terminal report. |
| `json` | The whole run as one JSON document. |
| `junit` | JUnit XML, the format CI services read. |
| a path | A [custom reporter](#custom-reporters) module, resolved from the working directory. |

The `json` and `junit` reports go to stdout, or to [`outputFile`](file#options) when it is set.

## Default

On a terminal, the run draws on a full screen built with [xAnsi](https://remotex-labs.github.io/xAnsi/):

```text
 xJet  running · 1 failed · 11 passed · 2 skipped · 1 running · 1 pending in 35 ms
╭ Tests ──────────────────────────────────────────────────────────────────╮
│  ⠧ src/fail.spec.ts                                                 35ms │
│    ✗ broken › fails                                                  1ms │
│    ⠧ broken › times out                                             16ms │
│  ✓ src/math.spec.ts                                                  9ms │
│❯   ✓ math › adds                                                     0ms │
╰─────────────────────────────────────────────────────────────────────────╯
╭ Details ────────────────────────────────────────────────────────────────╮
│math › adds                                                               │
│passed                                                                    │
╰─────────────────────────────────────────────────────────────────────────╯
██████████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░ suites
```

| Part | Content |
| --- | --- |
| Header | The state of the run, the failed, passed, skipped, and running tests, the suites still pending, and the elapsed time. |
| Tests | Every spec file with its tests under it, added as the worker starts them, with a spinner while they run and their time. |
| Details | The errors of the selected test or file, or its state when it passed. |
| Progress | The finished suites out of all of them. |

The list follows the running tests. The arrows, `j`, `k`, the mouse wheel, Page Up, Page Down, and Home move the selection
and stop following, and End follows again. The layout adapts to the terminal: from 120 columns the details sit on the right,
on a normal terminal they sit below the list, and below 22 rows they are hidden.

When the run ends, the screen closes and the report prints in the familiar form, so it is what stays in the shell history:
a `PASS` or `FAIL` line per suite, followed by its [logs](../log) and a `●` block per failed test.
Pressing `q` or Ctrl+C before the end prints `Test run interrupted` instead and exits with code `130`.

Each failure shows the error, a code frame of the first frame in your code, and the stack. Positions are mapped through
the source maps to the TypeScript source with [xMap](https://remotex-labs.github.io/xMap/).

The run ends with a summary:

| Line | Content |
| --- | --- |
| `Test Suites` | Failed and passed spec files. |
| `Tests` | Failed, passed, skipped, and todo tests. |
| `Time` | Wall time of the run. |
| `Seed` | The shuffle seed, when the order was [randomized](cli#randomized-order). |

The last line is `Ran all test suites.`, or the bail message when [`--bail`](cli#options) stopped the run early.

When the output is not a TTY, such as a pipe or a CI log, there is no screen: each suite prints as it finishes, with its colors.
Colors are removed only when the `NO_COLOR` environment variable is set, wherever the output goes.
The `CI` environment variable also turns the screen off. [`--verbose`](cli#options) lists every test, not only the failures.

::: tip 🎨 Terminal output
The screen, its widgets, and the colors come from [xAnsi](https://remotex-labs.github.io/xAnsi/), the remotex-labs ANSI toolkit.
Its [test runner guide](https://remotex-labs.github.io/xAnsi/guide/test-runner) walks through the same layout.
:::

## JSON

`json` prints one document when the run ends. It is the [`SummaryInterface`](#types) with each suite's `file` relative
to the project and ANSI colors stripped from messages.

```json
{
    "suites": [
        {
            "source": "/project/src/math.spec.ts",
            "file": "src/math.spec.ts",
            "tests": [
                { "path": [ "add" ], "name": "adds two numbers", "status": "passed", "duration": 0.4, "errors": [] }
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
    "bailed": false
}
```

## JUnit

`junit` writes one `testsuites` root with a `testsuite` per spec file and a `testcase` per test.
Skipped and todo tests carry a `skipped` element. An error outside any test, such as a build error or a failing
`afterAll` hook, becomes an extra test case with an `error` element, so CI shows it even when no test failed.

```bash
xjet -r junit --outputFile reports/junit.xml
```

## Custom reporters

A reporter module default-exports a class. xJet constructs it with the resolved configuration and calls the methods
it defines; every method is optional.

```ts
// reporters/count.reporter.ts
import type { ConfigInterface, ReporterInterface, SummaryInterface, TestResultInterface } from '@remotex-labs/xjet';

export default class CountReporter implements ReporterInterface {
    private failed: Array<string> = [];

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

The path is imported as an ES module, so point it at JavaScript, or at TypeScript when your Node.js runs `.ts` files directly.

### Methods

| Method | Called |
| --- | --- |
| `start(sources)` | Once before the first suite, with the spec files of the run. |
| `suiteStart(source)` | When a suite starts to run. |
| `testStart(source, path, name)` | When a test starts. |
| `testEnd(source, test)` | When a test ends, with its `TestResultInterface`. |
| `log(source, entry)` | For each line a suite logs at or above the configured `logLevel`. |
| `suiteEnd(result)` | When a suite ends, with its `SuiteResultInterface`. |
| `end(summary)` | Once after the last suite. It may return a promise, which xJet awaits. |

### Types

Every type is exported from `@remotex-labs/xjet`.

| Type | Fields |
| --- | --- |
| `TestResultInterface` | `path`, `name`, `status` (`passed`, `failed`, `skipped`, `todo`), `duration`, `errors`, `location` |
| `SuiteResultInterface` | `source`, `tests`, `errors` (outside any test), `logs`, `duration`, `failed` |
| `LogEntryInterface` | `level`, `message`, `path`, `location` |
| `SummaryInterface` | `suites`, `tests` (count per status), `failedSuites`, `duration`, `seed`, `bailed` |
| `ResolvedErrorInterface` | `name`, `message`, `frames` (mapped to the source) |
| `FrameInterface` | `fn`, `file`, `line`, `column` |
| `ReporterConstructorType` | `new (config: ConfigInterface) => ReporterInterface` |

## See also

- [CLI Options](cli)
- [Configuration File](file)
- [Log](../log)
- [Coverage](coverage)
