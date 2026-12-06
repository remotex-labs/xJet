# Release Notes

The current line is `v2.0.x`. Each release of `@remotex-labs/xjet` in this line is listed below, newest first.
For the lines before it see [Earlier releases](#earlier-releases).

## v2.0.0

xJet 2.0 is a rebuilt runner. Every spec file is bundled on its own and runs in a fresh worker thread,
with coverage, module mocks by id, and a live terminal report built in.

```bash
xjet src --coverage --randomize
```

- **Added**: Each spec file runs in its own `worker_threads` worker with the real Node.js globals, and
  [`parallel`](configuration/file#options) sets how many run at once (cores minus one by default).
- **Added**: Specs are bundled per file with esbuild into `node_modules/.cache/xjet` and reused while none of their inputs changed.
  A spec with a syntax error fails alone; the others still run.
- **Added**: [Coverage](configuration/coverage) from V8, mapped through source maps to your TypeScript lines, functions, and branches,
  with `text`, `lcov`, and `json` reports and thresholds that fail the run. No external coverage library is needed.
- **Added**: [`xJet.mock('module-id', factory)`](mocks/mock#mocking-a-module-by-id) replaces a module for the whole spec,
  whether it is bundled, external, or a Node.js built-in.
- **Added**: [`xJet.stubGlobal`, `xJet.stubEnv`, and `xJet.unstubAll`](mocks/stubs) - temporary globals and environment variables.
- **Added**: [`xJet.flushPromises()` and `xJet.waitFor()`](mocks/timer#async-helpers) for code that settles asynchronously.
- **Added**: [`--exact`](configuration/cli#selecting-tests) runs a test or describe by its literal full name, for IDE integrations.
- **Added**: [`--seed`](configuration/cli#options) reproduces a randomized order; the seed is printed in the summary.
- **Added**: [`--clearMocks`, `--resetMocks`, and `--restoreMocks`](configuration/cli#options) clean every mock before each test.
- **Added**: [Custom reporters](configuration/output#custom-reporters) are classes with optional
  `start`, `suiteStart`, `testStart`, `testEnd`, `log`, `suiteEnd`, and `end` methods.
- **Added**: The global [`fail(message)`](tests/test#failing-a-test-on-purpose) and `expect.assertions(n)` / `expect.hasAssertions()`.
- **Added**: Mocks expose `_isMockFunction`, `getMockName()`, `mockName()`, `mock.lastCall`, and a global `invocationCallOrder`.
- **Added**: The `MockOfType`, `SpyOfType`, and `DeepPartialType` helper types, and `mockReturnValue` / `mockResolvedValue` accept deep-partial values.
- **Changed**: The terminal report is built on [xAnsi](https://remotex-labs.github.io/xAnsi/) 2: a live area with a spinner per running suite,
  its current test, and a progress bar, then a `PASS` or `FAIL` block per suite with its logs and failures.
  Without a TTY or in CI it prints plain lines without colors, and `NO_COLOR` is honored.
- **Changed**: Failures show a code frame of the first frame in your code, mapped to TypeScript through
  [xMap](https://remotex-labs.github.io/xMap/).
- **Changed**: An uncaught exception or unhandled rejection during a test fails that test; outside a test it fails the suite.
- **Changed**: [`--filter`](configuration/cli#selecting-tests) is an unanchored regular expression matched against the full name `describe > test`.
- **Changed**: [`--bail`](configuration/cli#options) stops the whole run at the first failed suite and terminates the suites still running.
- **Changed**: [`--watch`](configuration/cli#watch-mode) reruns only the specs whose bundled inputs changed, and picks up new spec files.
- **Changed**: [`exclude`](configuration/file#options) adds to the defaults (`node_modules` and `.git`) instead of replacing them.
- **Changed**: `expect` comes from [xJet-expect](https://remotex-labs.github.io/xJet-expect/) 3.0.
- **Changed**: The command line is parsed with `node:util`; yargs is gone.
- **Changed**: Node.js 22 or later is required.
- **Removed**: External runners and the packets protocol; [`userArgv`](/v1.5.x/configuration/file) and `testRunners` are no longer read.
- **Removed**: Tracking of bound `this` values through a patched `Function.prototype.bind`.
- **Migration**: Replace `xExpect` with `expect`; the global and the `@remotex-labs/xjet-expect` export are both named `expect`.
- **Migration**: Use lowercase log levels (`'info'`, `'debug'`); the old capitalized names such as `'Debug'` are still accepted.
- **Migration**: Move `userArgv` and `testRunners` out of `config.xjet.ts`; runs that depend on external runners should stay on 1.5 until they return.
- **Migration**: `exclude` entries no longer need to repeat `node_modules`.
- **Migration**: A `describe` body must be synchronous; one that returns a promise throws.

Snapshots, a typecheck mode, and external runners are not part of 2.0.

## Earlier releases

- [v1.5.x](/v1.5.x/release) - the 1.2 to 1.5 line (archived docs).
- [v1.1.x](/v1.1.x/guide) - the 1.1 line (archived docs).
- [v1.0.x](/v1.0.x/guide) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [CLI Options](configuration/cli)
- [Configuration File](configuration/file)
