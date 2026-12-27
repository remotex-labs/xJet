# Release Notes

::: warning 🗄️ Archived version
These are the notes for an archived version. See the [current release notes](/release) for the supported line.
The 2.1 line lets `fail` take an error or any value, as Jest's does.
:::

What changed in the `v2.0.x` line of `@remotex-labs/xjet`, newest first.
For the lines before it see [Earlier releases](#earlier-releases).

## v2.0.1

- **Fixed**: [`--coverage`](configuration/coverage) works right after installing xJet.
  In 2.0.0, xJet-coverage was an optional peer that no package manager installs on its own,
  so `xjet --coverage` stopped with `Coverage needs the @remotex-labs/xjet-coverage package`.
  It is now a dependency of xJet and installs with it, and a project that already installed it keeps working.
- **Changed**: The unused `@remotex-labs/xinject` dependency is gone, so installing xJet fetches one package fewer.

## v2.0.0

xJet 2.0 is a rebuilt runner. Every spec file is bundled on its own and runs in a fresh worker thread or on a remote runner,
with coverage, module mocks by id, and a live terminal report built in.

```bash
xjet src --coverage --randomize
```

- **Added**: Each spec file runs in its own `worker_threads` worker with the real Node.js globals, and
  [`parallel`](configuration/file#options) sets how many run at once (cores minus one by default).
- **Added**: Specs are bundled in memory with esbuild on every run, as CommonJS by default or as ES modules with
  [`build.format: 'esm'`](configuration/file#build-options). A spec that fails to build fails alone, and the others still run.
- **Added**: Results stream back as each test ends, so a suite whose worker crashes keeps the results it already sent
  and fails with the reason. See [How a run works](guide#how-a-run-works).
- **Added**: [Coverage](configuration/coverage) on workers and remote runners alike, through the optional
  [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/) package, under Jest's flat option names:
  `coverage`, `coverageReporters` (`text` by default), `coverageDirectory`, `coverageAll`,
  and [`coverageThreshold`](configuration/coverage#thresholds). Any coverage flag turns coverage on.
- **Added**: [`coverageInclude` and `coverageExclude`](configuration/coverage#choosing-the-files) take globs, as many as needed,
  in the config file and on the command line, and `dist`, `node_modules`, specs, and config files are
  [always left out](configuration/coverage#what-is-always-left-out),
  along with the folders that a `!` glob of `files` leaves out of the spec search. Jest's `collectCoverageFrom` is an alias of `coverageInclude`.
- **Added**: [`xJet.mock('module-id', factory)`](mocks/mock#mocking-a-module-by-id) replaces a module for the whole spec,
  whether it is bundled, external, or a Node.js built-in, without reaching any other spec.
- **Added**: [`xJet.stubGlobal`, `xJet.stubEnv`, and `xJet.unstubAll`](mocks/stubs) - temporary globals and environment variables.
- **Added**: [`xJet.flushPromises()`, `xJet.waitFor()`, and `xJet.sleep()`](mocks/timer#async-helpers) for code that settles asynchronously.
- **Added**: [`--exact`](configuration/cli#selecting-tests) runs a test or describe by its literal full name, for IDE integrations.
- **Added**: [`--seed`](configuration/cli#randomized-order) reproduces a randomized order, and the summary prints the seed.
- **Added**: [`--clearMocks`, `--resetMocks`, and `--restoreMocks`](configuration/cli#options) clean every mock before each test.
- **Added**: [Custom reporters](configuration/output#custom-reporters) are classes with optional
  `start`, `suiteStart`, `describeStart`, `describeEnd`, `testStart`, `testEnd`, `log`, `suiteEnd`, and `end` methods.
  Each suite result lists its `describes` with their durations, and the `json` report includes them.
- **Added**: [Watch mode](configuration/cli#watch-mode) reruns only the specs that bundle a changed file, picks up new spec files,
  reloads on a config change, and takes single-key shortcuts.
- **Added**: [`encodeError`, `encodeEvent`, and `decodeEvent`](configuration/runners#helpers) for remote runners.
- **Added**: The global [`fail(message)`](tests/test#failing-a-test-on-purpose), and
  [`expect.assertions(n)` and `expect.hasAssertions()`](tests/test#counting-assertions).
- **Added**: Mocks expose `_isMockFunction`, `getMockName()`, `mockName()`, `mock.lastCall`, and a global `invocationCallOrder`.
- **Added**: The [`MockOfType`, `SpyOfType`, and `DeepPartialType`](mocks/fn#typing-mocks) helper types, which take what `xJet.mock` and
  `xJet.spyOn` return without casts, and `mockReturnValue` / `mockResolvedValue` accept deep-partial values.
- **Added**: [Snapshots](xjet-expect/snapshot) with `toMatchSnapshot(hint?)`, kept in `__snapshots__/<spec>.snap`, and
  `toMatchInlineSnapshot()`, written into the test through the source map. They work on remote runners too.
- **Added**: [`-u`, `--updateSnapshot`](configuration/cli#options) rewrites the snapshots that do not match, and the summary counts
  the snapshots written and updated.
- **Added**: [Obsolete snapshots](xjet-expect/snapshot#obsolete-snapshots), the ones that no test checked, are counted in the summary,
  and `-u` removes them. The snapshots of failed, skipped, or filtered tests are never obsolete.
- **Added**: A [describe without a test](tests/describe) prints a warning at its line, and a spec whose describes hold no test fails.
- **Added**: The [`teamcity` reporter](configuration/output#teamcity) prints service messages, so IntelliJ IDEA and TeamCity build a live test tree.
  A test starts in the tree as it starts running, its logs attach to it, todo and skipped tests carry `metainfo` for the xJet plugin,
  and a failed comparison opens in the IDE's diff viewer.
- **Added**: An error's [`cause` chain and the errors of an `AggregateError`](configuration/output#default) print under it as `Caused by:`, each with its own stack.
- **Added**: [`--noStackTrace`](configuration/cli#options) leaves the stack out of failures and keeps the message and the code frame.
- **Added**: [`--debug`](configuration/cli#debugging) stops at breakpoints in the TypeScript sources: suites carry their
  source maps inline, nothing times out, and one suite runs at a time. Locally, the spec runs in the main process,
  where an attached debugger turns the mode on, and on a [remote runner](configuration/runners#debugging) the script carries its map.
- **Added**: [`--runner <name>`](configuration/cli#options) runs the suites on one test runner of the config.
- **Added**: [`--changed` and `--changedSince <ref>`](configuration/cli#changed-files) run only the specs that git changes affect,
  by the files that each spec bundles.
- **Added**: A spec that does not build shows each esbuild error with its notes and the code frame of its place.
- **Added**: [`xJet.spyOn(target, key, 'get' | 'set')`](mocks/spy#getters-and-setters) spies on one accessor of a property, as in Jest.
- **Added**: [`xJet.stripAnsi(text)`](mocks/stubs#comparing-terminal-output) removes ANSI escape sequences from captured output.
- **Added**: After its last test, a suite [waits for the timers it left running](tests/test#work-left-running-after-a-test), up to the timeout,
  so an error they throw still fails it, and timers still pending at the end are reported as a warning.
- **Added**: What a spec writes to `process.stdout` or `process.stderr` becomes a [log](log#where-logs-go) of its suite,
  so it prints in the suite's block instead of over the live report.
- **Changed**: The [default reporter](configuration/output#default) opens every run with the xJet logo and version, as xBuild does.
- **Changed**: The terminal report prints a Jest-style `PASS` or `FAIL` block per suite as it finishes, under a small live footer
  built on [xAnsi](https://remotex-labs.github.io/xAnsi/) 2 with the running files and a progress bar. It stays inline,
  so it works in watch mode and reflows on resize.
  Without a TTY or in CI it prints plain lines and keeps the colors, which only `NO_COLOR` removes.
- **Changed**: Failures show a code frame of the first frame in your code, mapped to TypeScript through
  [xMap](https://remotex-labs.github.io/xMap/).
- **Changed**: An uncaught exception or unhandled rejection during a test fails that test, and outside a test it fails the suite.
- **Changed**: [`xJet.restoreAllMocks()` and `restoreMocks`](mocks/stubs#restoring-with-the-mocks) also undo every stub.
- **Changed**: [`--filter`](configuration/cli#selecting-tests) is an unanchored regular expression matched against the full name `describe > test`.
- **Changed**: [`--bail`](configuration/cli#options) stops the whole run at the first failed suite and stops the suites still running.
- **Changed**: [`files`](configuration/file#options) is a list of globs, where a leading `!` leaves files out, and positional paths
  narrow the run. `node_modules` and dot folders are always skipped.
- **Changed**: [JUnit](configuration/output#junit) writes one `testsuites` root, names the runner as each suite's `package`,
  and joins the runner and the describe path with `.` in each `classname`. Each failure carries its message, a code frame, and the stack.
- **Changed**: `expect` comes from [xJet-expect](https://remotex-labs.github.io/xJet-expect/) 3.0.
- **Changed**: The command line is parsed in two passes, as in xBuild: `--config` first, so the config file loads
  and can add [project flags](configuration/file#project-flags) with `userArgv`, then a strict parse with grouped help.
  Unknown flags and invalid values exit with code `2`.
- **Changed**: Node.js 22 or later is required.
- **Changed**: [Remote runners](configuration/runners) receive one self-contained script per suite and pass its binary events
  back unchanged. `dispatch` receives a numeric suite id, `connect` no longer receives the command line,
  and the report shows each suite with its runner.
- **Removed**: The `suites` and `exclude` options, now covered by positional paths and `!` globs in `files`.
- **Removed**: Tracking of bound `this` values through a patched `Function.prototype.bind`.
- **Migration**: Replace `xExpect` with `expect`. The global and the `@remotex-labs/xjet-expect` export are both named `expect`.
- **Migration**: Use lowercase log levels (`'info'`, `'debug'`). The old capitalized names such as `'Debug'` are still accepted.
- **Migration**: Move `suites` to positional paths, and `exclude` entries to `!` globs in [`files`](configuration/file#options).
- **Migration**: A remote server sends the bytes of each event back as they are, gives the sandbox `setTimeout`, `clearTimeout`,
  `performance`, and `Buffer`, and reports a load error with `encodeError` instead of `encodeErrorSchema`.
  See the [TCP sandbox example](configuration/runners#example-a-tcp-sandbox).
- **Migration**: A `describe` body must be synchronous, and one that returns a promise throws.
- **Migration**: Specs run against the real globals of their worker, so a global that a test changes stays changed for the rest of its file.
  Use [`xJet.stubGlobal`](mocks/stubs) for global overrides. See [How a run works](guide#how-a-run-works).

## Earlier releases

- [v1.5.x](/v1.5.x/release) - the 1.2 to 1.5 line (archived docs).
- [v1.1.x](/v1.1.x/release) - the 1.1 line (archived docs).
- [v1.0.x](/v1.0.x/release) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [CLI Options](configuration/cli)
- [Configuration File](configuration/file)
