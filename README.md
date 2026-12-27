# xJet

[![Documentation](https://img.shields.io/badge/Documentation-orange?logo=typescript&logoColor=f5f5f5)](https://remotex-labs.github.io/xJet/)
[![npm version](https://img.shields.io/npm/v/@remotex-labs/xjet.svg)](https://www.npmjs.com/package/@remotex-labs/xjet)
[![downloads](https://img.shields.io/npm/dm/@remotex-labs/xjet?label=npm%20downloads)](https://www.npmjs.com/package/@remotex-labs/xjet)
[![License: MPL 2.0](https://img.shields.io/badge/License-MPL_2.0-brightgreen.svg)](https://opensource.org/licenses/MPL-2.0)
[![Test CI](https://github.com/remotex-labs/xJet/actions/workflows/ci.yml/badge.svg)](https://github.com/remotex-labs/xJet/actions/workflows/ci.yml)
[![Discord](https://img.shields.io/discord/1364348850696884234?logo=Discord&label=Discord)](https://discord.gg/BnEUkXJC)
[![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-blue)](https://deepwiki.com/remotex-labs/xJet)

A test runner for TypeScript and JavaScript. Its mission is to help you "Run Automated Tests Anywhere, Effortlessly."

xJet has a Jest-like API with `describe`, `test`, `it`, hooks, and `expect`. Every spec file is bundled with esbuild and
runs in its own worker thread, several at a time, and every stack trace, log line, and coverage line points back to your
TypeScript source.

## Key Features

- **Familiar API**: `describe`, `test`, `it`, `beforeAll`, `afterEach`, `.each` tables, and `.skip` / `.only` / `.todo` / `.failing`.
- **Isolated and parallel**: one fresh `worker_threads` worker per spec file, with real Node.js globals.
- **Mocks that reach**: mock a binding, a whole module by id, a property, a global, or an environment variable.
- **Remote runners**: run the same suites on a sandbox server, container, or device, with every result mapped back to your source.
- **Coverage**: lines, functions, and branches of your TypeScript, with thresholds, on any engine, remote runners included,
  through the optional [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/) package.
- **Readable output**: a live terminal view, code frames mapped to TypeScript, and JSON, JUnit, TeamCity, or custom reporters.
- **Snapshots**: `toMatchSnapshot` with snapshot files, and `toMatchInlineSnapshot` written into the call, with `-u` to update.
- **Fake timers**: `setTimeout`, `setInterval`, and `Date.now` under your control, plus `waitFor` and `flushPromises`.
- **Debugging**: breakpoints in your TypeScript sources, locally or on a remote runner, with `--debug`.

## Installation

```bash
npm install -D @remotex-labs/xjet
# or
pnpm add -D @remotex-labs/xjet
# or
yarn add -D @remotex-labs/xjet
```

xJet requires Node.js 22 or later.

## Quick start

Any file that ends in `.spec.ts` or `.test.ts` is a spec, and the test API is global:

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

```bash
npx xjet
```

## CLI

```bash
xjet [options] [paths or globs...]
```

| Flag | Description |
| --- | --- |
| `-c`, `--config <file>` | Config file (default `xJet/config.xjet.ts`). |
| `-f`, `--filter <regex>` | Run tests whose full name `describe > test` matches. |
| `-e`, `--exact <name>` | Run the test or describe with exactly this full name. |
| `-r`, `--reporter <name>` | `default`, `json`, `junit`, `teamcity`, or the path of a reporter module. |
| `-o`, `--outputFile <file>` | Write the `json` or `junit` report to a file. |
| `-l`, `--logLevel <level>` | `silent`, `error`, `warn`, `info`, or `debug`. |
| `-t`, `--timeout <ms>` | Default timeout of tests and hooks (5000). |
| `-p`, `--parallel <n>` | Suites that run at once (cores minus one). |
| `-b`, `--bail` | Stop at the first failed suite. |
| `-w`, `--watch` | Rerun the affected specs when files change. |
| `--changed`, `--changedSince <ref>` | Run only the specs that git changes affect. |
| `--debug`, `--runner <name>` | Debug the specs, and pick the remote runner to debug on. |
| `--noStackTrace` | Leave the stack frames out of failures. |
| `--coverage`, `--co` | Collect and report coverage. |
| `--coverageInclude`, `--coverageExclude <globs...>` | Globs of the files to report, and to leave out. |
| `-u`, `--updateSnapshot` | Rewrite the snapshots that do not match. |
| `--randomize`, `--seed <n>` | Shuffle the test order, reproducibly. |
| `--clearMocks`, `--resetMocks`, `--restoreMocks` | Clean every mock before each test. |

The process exits with `0` when everything passed, `1` when a test, suite, or coverage threshold failed, and `2` when
the run could not start. See [CLI Options](https://remotex-labs.github.io/xJet/configuration/cli) for every flag.

## Configuration

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    files: [ 'src/**/*.spec.ts' ],
    timeout: 10_000,
    restoreMocks: true,
    coverage: true,
    coverageExclude: [ 'src/generated/**' ],
    coverageReporters: [ 'text', 'lcov' ],
    coverageThreshold: { global: { lines: 90, branches: 80 } }
} satisfies xJetConfig;
```

## Coverage

Install [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/) next to xJet, then run with `--coverage`:

```bash
npm install -D @remotex-labs/xjet-coverage
npx xjet --coverage
```

It adds counters to your source as it builds, so coverage works on every runner, local or remote, and prints a
table of line, function, and branch percentages with the uncovered lines. Add reporters such as `json`, `lcov`, or `clover`
with `--cr` to write the files that WebStorm and CI services read to `coverage/`, and set thresholds to fail the run when
coverage drops. It is a separate package so a project that never collects coverage does not download its native parser.

## Mocking

```ts
import { readFileSync } from 'fs';
import { loadConfig } from './config';
import { notify } from './notify';

// Replace a module for the whole spec, bundled, external, or built-in
xJet.mock('fs', actual => ({ ...actual, readFileSync: xJet.fn(() => '{"port":8080}') }));

test('loads the config and notifies', () => {
    xJet.mock(notify);                       // replace one imported binding
    xJet.stubEnv('NODE_ENV', 'test');        // set an environment variable for this test

    expect(loadConfig().port).toBe(8080);
    expect(readFileSync).toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('loaded');

    xJet.restoreAllMocks();                  // restores mocks, spies, and stubs
});
```

Matchers come from [xJet-expect](https://remotex-labs.github.io/xJet-expect/).

## Documentation

Full guides and the API reference live at **[remotex-labs.github.io/xJet](https://remotex-labs.github.io/xJet/)**:

- [Getting Started](https://remotex-labs.github.io/xJet/guide)
- [Release Notes](https://remotex-labs.github.io/xJet/release)
- [CLI Options](https://remotex-labs.github.io/xJet/configuration/cli)
- [Debugging](https://remotex-labs.github.io/xJet/configuration/cli#debugging)
- [Coverage](https://remotex-labs.github.io/xJet/configuration/coverage)
- [Reporters](https://remotex-labs.github.io/xJet/configuration/output)
- [Tests](https://remotex-labs.github.io/xJet/tests/test)
- [Mocks](https://remotex-labs.github.io/xJet/mocks/mock)
- [Timers](https://remotex-labs.github.io/xJet/mocks/timer)
- [Snapshots](https://remotex-labs.github.io/xJet/xjet-expect/snapshot)

## Contributing

Contributions are welcome!\
Please see our [Contributing Guide](CONTRIBUTING.md) for details.

## Links

[Documentation](https://remotex-labs.github.io/xJet/), [GitHub Repository](https://github.com/remotex-labs/xJet), [Issue Tracker](https://github.com/remotex-labs/xJet/issues), [npm Package](https://www.npmjs.com/package/@remotex-labs/xjet)

## License

This project is licensed under the Mozilla Public License 2.0 - see the [LICENSE](LICENSE) file for details.
