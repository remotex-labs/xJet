---
outline: deep
---

# Getting Started

xJet is a test runner for TypeScript and JavaScript with a Jest-like API.
Each spec file is bundled with esbuild and runs in its own worker thread, so suites are isolated and run in parallel,
and every stack trace, log, and coverage line points back to your TypeScript source.

## Install

::: code-group

```bash [npm]
npm install -D @remotex-labs/xjet
```

```bash [pnpm]
pnpm add -D @remotex-labs/xjet
```

```bash [yarn]
yarn add -D @remotex-labs/xjet
```

:::

xJet requires Node.js 22 or later.

## Write a spec

Any file that ends in `.spec.ts` or `.test.ts` is a spec. The test API is global, so a spec needs no imports for it.

```ts
// src/math.spec.ts
import { add } from './math';

describe('add', () => {
    test('adds two numbers', () => {
        expect(add(1, 2)).toBe(3);
    });

    test.each([
        [ 1, 1, 2 ],
        [ 2, 3, 5 ]
    ])('%d + %d = %d', (a, b, sum) => {
        expect(add(a, b)).toBe(sum);
    });
});
```

For the global types, add the package to the `types` of your `tsconfig.json`:

```json
{
    "compilerOptions": {
        "types": [ "@remotex-labs/xjet" ]
    }
}
```

## Run it

```bash
npx xjet                 # every spec in the project
npx xjet src/parser      # the specs in one folder
npx xjet -f "add"        # only tests whose full name matches a regex
npx xjet --coverage      # with a coverage report, after installing @remotex-labs/xjet-coverage
npx xjet --watch         # rerun specs when their files change
```

Each suite prints a `PASS` or `FAIL` block as it finishes, with its logs and failures, and the run ends with a summary of suites, tests, and time.
On a terminal, a small footer under the report shows the running files and a progress bar until the run ends.
In CI or when the output is not a TTY, the same information is printed as plain lines, with colors; set `NO_COLOR` to remove them.

The process exits with `0` when every suite passed, `1` when a test, a suite, or a coverage threshold failed,
and `2` when the run could not start, such as for an unknown flag, a broken config file, or no spec file that matches.

## How a run works

| Step | What happens |
| --- | --- |
| Discovery | Files that match the [`files`](configuration/file#options) globs become suites, and positional paths narrow the set. `node_modules` and dot folders are skipped. |
| Build | Each spec is bundled with esbuild in memory, as CommonJS with an external source map, on every run. |
| Run | Up to [`parallel`](configuration/cli#options) suites run at once, each in a fresh worker thread with the real `process` and Node.js globals, or on [remote runners](configuration/runners). A [debugged](configuration/cli#debugging) local run executes its one spec in the main process instead. |
| Report | Results, logs, and errors stream back to the [reporter](configuration/output) as each test ends, and stack traces are mapped to the original sources. |
| Coverage | When [coverage](configuration/coverage) is on, the counters built into each covered file report from every worker and runner, and are merged. |

A spec that fails to compile is reported as a failed suite on its own, and the other suites still run.
A worker that crashes or exits keeps the results that its suite already sent, and the suite fails with the reason.

::: warning ⚠️ Specs share the real globals of their worker
Since 2.0, a spec runs against the real `globalThis` of its worker, not a copy, so a global it changes stays changed
for every later test in the same file. Each spec file still gets a fresh worker, so nothing leaks into other files.

This also brings out bugs that 1.x hid. Some globals, `process` among them, are accessors: copying their descriptors
onto another object keeps the setter, so code that then assigns an override through that object replaces the host's value.

```ts
const base = {};
Object.defineProperties(base, Object.getOwnPropertyDescriptors(globalThis));
Object.assign(base, { process: { cwd: () => '/fake' } }); // [!code error]
process.platform; // undefined - the real process was replaced
```

Define the override with `Object.defineProperty(base, 'process', { value, writable: true, configurable: true })` instead,
so it shadows the copied accessor rather than calling it.
In a spec, change globals with [`xJet.stubGlobal`](mocks/stubs) or [`xJet.spyOn`](mocks/spy), which
[`restoreAllMocks`](mocks/stubs#restoring-with-the-mocks) puts back, rather than assigning them directly.
:::

## Errors

A test fails when its body throws, its promise rejects, an assertion fails, or it runs past its timeout.
An uncaught exception or unhandled rejection while a test is running also fails that test.
The same error outside a test, for example from work a finished test left running, fails the suite.

After its last test, a suite waits while the timers it started are still pending, up to the test timeout,
so an error that such a timer throws still fails the suite and is mapped to your source.
Timers that are still pending at the end are reported as a warning, `The suite left 1 timer running after its last test.`,
since they hold work that never finished. Clear them in an `afterEach` or `afterAll` hook.

Each failure shows the error, a code frame of the first frame in your code, and the stack mapped to TypeScript.
Frames from xJet, Node.js, and `node_modules` are hidden unless you pass [`--verbose`](configuration/cli#options),
and [`--noStackTrace`](configuration/cli#options) hides the stack altogether.
An error's `cause` chain and the errors of an `AggregateError` follow it, each with its own stack.

## The API at a glance

| Area | Globals |
| --- | --- |
| [Tests](tests/test) | `test`, `it`, `.skip`, `.only`, `.todo`, `.failing`, `.each`, `fail()` |
| [Groups](tests/describe) | `describe`, `.skip`, `.only`, `.each` |
| [Hooks](tests/hooks) | `beforeAll`, `afterAll`, `beforeEach`, `afterEach` |
| [Matchers](xjet-expect/equality) | `expect`, from [xJet-expect](https://remotex-labs.github.io/xJet-expect/) |
| [Mocks](mocks/fn) | `xJet.fn`, `xJet.mock`, `xJet.spyOn`, `xJet.clearAllMocks`, `xJet.resetAllMocks`, `xJet.restoreAllMocks` |
| [Stubs](mocks/stubs) | `xJet.stubGlobal`, `xJet.stubEnv`, `xJet.unstubAll` |
| [Timers](mocks/timer) | `xJet.useFakeTimers`, `xJet.advanceTimersByTime`, `xJet.runAllTimers`, `xJet.waitFor`, and more |
| [Logs](log) | `xJet.log`, `xJet.info`, `xJet.warn`, `xJet.error`, `xJet.debug` |

## A fuller example

```ts
import type { MockOfType } from '@remotex-labs/xjet';
import { readFileSync } from 'fs';
import { loadUser } from './user';

xJet.mock('fs', actual => ({ ...actual, readFileSync: xJet.fn(() => '{"name":"Alice"}') }));

describe('loadUser', () => {
    afterEach(() => {
        xJet.restoreAllMocks();
    });

    test('reads the user file', () => {
        expect(loadUser('alice').name).toBe('Alice');
        expect(readFileSync).toHaveBeenCalledWith('users/alice.json', 'utf8');
    });

    test('logs a warning for a missing name', () => {
        const warn = xJet.spyOn(console, 'warn');
        (readFileSync as MockOfType<typeof readFileSync>).mockReturnValueOnce('{}');
        loadUser('nobody');
        expect(warn).toHaveBeenCalled();
    });
});
```

## See also

- [Release Notes](release)
- [CLI Options](configuration/cli)
- [Configuration File](configuration/file)
- [Mock](mocks/mock)
- [xJet-expect](https://remotex-labs.github.io/xJet-expect/)
