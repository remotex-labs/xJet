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
- **Added**: [Coverage](configuration/coverage) on any engine, workers and remote runners alike, through the optional
  [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/) package: counters built into your TypeScript count its lines,
  functions, and branches, with Jest's table, reporters, settings, and thresholds: `text`, `text-summary`, `json`,
  `lcov` with its HTML report, `html`, `clover`, `cobertura`, `teamcity`, and more, under Jest's option names in the config
  file and on the command line.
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
- **Changed**: The terminal report prints a Jest-style `PASS` or `FAIL` block per suite as it finishes, under a small live footer
  built on [xAnsi](https://remotex-labs.github.io/xAnsi/) 2 with the running files and a progress bar. It stays inline,
  so it works in watch mode and reflows on resize.
  Without a TTY or in CI it prints plain lines and keeps the colors, which only `NO_COLOR` removes.
- **Changed**: Failures show a code frame of the first frame in your code, mapped to TypeScript through
  [xMap](https://remotex-labs.github.io/xMap/).
- **Changed**: An uncaught exception or unhandled rejection during a test fails that test; outside a test it fails the suite.
- **Changed**: [`--filter`](configuration/cli#selecting-tests) is an unanchored regular expression matched against the full name `describe > test`.
- **Changed**: [`--bail`](configuration/cli#options) stops the whole run at the first failed suite and terminates the suites still running.
- **Changed**: [`--watch`](configuration/cli#watch-mode) reruns only the specs whose bundled inputs changed, and picks up new spec files.
- **Changed**: [`exclude`](configuration/file#options) adds to the defaults (`node_modules` and `.git`) instead of replacing them.
- **Changed**: `expect` comes from [xJet-expect](https://remotex-labs.github.io/xJet-expect/) 3.0.
- **Changed**: The command line is parsed in two passes, as in xBuild: `--config` first, so the config file loads before the rest,
  then a strict parse with grouped help and usage examples. Unknown flags and invalid values exit with code `2`.
- **Changed**: Node.js 22 or later is required.
- **Changed**: [Remote runners](configuration/runners) run a self-contained runtime and send JSON events through `dispatch`,
  replacing the binary packets; `connect` no longer receives the command line, and the report shows each suite with its runner.
- **Removed**: [`userArgv`](/v1.5.x/configuration/file) is no longer read.
- **Removed**: Tracking of bound `this` values through a patched `Function.prototype.bind`.
- **Migration**: Replace `xExpect` with `expect`; the global and the `@remotex-labs/xjet-expect` export are both named `expect`.
- **Migration**: Use lowercase log levels (`'info'`, `'debug'`); the old capitalized names such as `'Debug'` are still accepted.
- **Migration**: Move `userArgv` out of `config.xjet.ts`.
- **Migration**: A remote server passes the messages of a suite through as JSON text, and reports a load error with
  `encodeError` instead of `encodeErrorSchema`; see the [TCP sandbox example](configuration/runners#example-a-tcp-sandbox).
- **Migration**: `exclude` entries no longer need to repeat `node_modules`.
- **Migration**: A `describe` body must be synchronous; one that returns a promise throws.
- **Migration**: Specs run against the real globals of their worker, so a global a test changes stays changed for the rest of its file,
  and code that writes through a copied global accessor such as `process` now changes the real one.
  Use [`xJet.stubGlobal`](mocks/stubs) for global overrides; see [How a run works](guide#how-a-run-works).

Snapshots and a typecheck mode are not part of 2.0.

## Earlier releases

- [v1.5.x](/v1.5.x/release) - the 1.2 to 1.5 line (archived docs).
- [v1.1.x](/v1.1.x/guide) - the 1.1 line (archived docs).
- [v1.0.x](/v1.0.x/guide) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [CLI Options](configuration/cli)
- [Configuration File](configuration/file)
