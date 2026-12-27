# Configuration File

A config file sets the options of every run in one place. xJet reads `xJet/config.xjet.ts` from the project root by default,
and `-c` / `--config` names another one. The file may be TypeScript or JavaScript and default-exports the options.

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    files: [ 'src/**/*.spec.ts' ],
    timeout: 10_000,
    coverage: true,
    coverageInclude: [ 'src/**' ],
    coverageThreshold: { global: { lines: 90 } }
} satisfies xJetConfig;
```

The file is compiled with esbuild, its packages left external, and runs in a sandbox that shares the globals of the process,
so it can import other modules and read `process.env` like any script.
An import of `@remotex-labs/xjet` gets the xJet that is running.
A missing file is not an error, and xJet then runs with the defaults and the flags.

## Precedence

The defaults come first, then the config file, then the flags you typed on the [command line](cli),
each replacing the one before key by key.
`build` is the one key that merges, one level deep, so setting `build.external` keeps the default `platform`.

The values of the file go through the same checks as the flags.
A `filter` that is not a regular expression stops the run, and a log level in any case is accepted.
A key that is the alias of a flag, such as Jest's `collectCoverageFrom`, counts as the flag's own name.
The flags that pick what one run does, `--changed`, `--changedSince`, `--debug`, and `--runner`, exist only on the [command line](cli#options).

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `files` | `Array<string>` | `[ '**/*.test.ts', '**/*.spec.ts' ]` | Globs that make a file a spec, matched against the path relative to the project. A leading `!` leaves files out of the spec search and of [coverage](coverage#excludes-of-the-spec-search). |
| `filter` | `Array<string>` | none | Regular expressions that a test's full name must match. See [Selecting tests](cli#selecting-tests). |
| `exact` | `Array<string>` | none | Exact names to run, such as `'parser > reads %d'`, or JSON arrays of names. |
| `timeout` | `number` | `5000` | Default timeout of tests and hooks, in milliseconds. |
| `parallel` | `number` | cores minus one | Suites that run at the same time, each in its own worker thread. |
| `bail` | `boolean` | `false` | Stop the run at the first failed suite. |
| `watch` | `boolean` | `false` | Rerun the affected suites when a file changes. See [Watch mode](cli#watch-mode). |
| `randomize` | `boolean` | `false` | Shuffle the test order inside each describe. |
| `seed` | `number` | random | Seed of the shuffle, to reproduce an order. |
| `reporter` | `string` | `'default'` | `'default'`, `'json'`, `'junit'`, or the path of a [reporter module](output#custom-reporters). |
| `outputFile` | `string` | stdout | File that receives the `json` or `junit` report. |
| `logLevel` | `'silent' \| 'error' \| 'warn' \| 'info' \| 'debug'` | `'info'` | Least severe [log](../log) level that is printed. |
| `verbose` | `boolean` | `false` | List every test and keep xJet, Node.js, and `node_modules` frames in stack traces. |
| `noStackTrace` | `boolean` | `false` | Leave the stack frames out of failures, keeping the message and the code frame. |
| `clearMocks` | `boolean` | `false` | Clear the calls of every mock before each test. |
| `resetMocks` | `boolean` | `false` | Reset every mock before each test. |
| `restoreMocks` | `boolean` | `false` | Restore every mock and stub before each test. |
| `updateSnapshot` | `boolean` | `false` | Rewrite the [snapshots](../xjet-expect/snapshot) that do not match, as `-u` does. |
| `coverage` | `boolean` | `false` | Collect coverage. See [Coverage](coverage) for the other coverage keys. |
| `coverageReporters` | `Array<name \| [ name, options ]>` | `[ 'text' ]` | The coverage reporters. |
| `coverageDirectory` | `string` | `'coverage'` | Folder that receives the coverage report files. |
| `coverageAll` | `boolean` | `false` | Also report the covered files that no spec imports, at 0%. |
| `coverageInclude` | `Array<string>` | `[ '**' ]` | Globs of the files to report coverage for. See [Choosing the files](coverage#choosing-the-files). |
| `coverageExclude` | `Array<string>` | `[]` | Globs of the files to leave out, added to the [built-in excludes](coverage#what-is-always-left-out). |
| `coverageThreshold` | `Record<string, thresholds>` | none | Minimums that fail the run. See [Thresholds](coverage#thresholds). |
| `build` | esbuild `BuildOptions` | see below | Options for bundling the specs. |
| `testRunners` | `Array<TestRunnerInterface>` | none | Run the suites on remote environments instead of local workers. See [Remote Runners](runners). |
| `userArgv` | `Record<string, Options>` | none | Flags that the project adds to the command line. See [Project flags](#project-flags). |

The spec search always skips `node_modules` and the folders whose name starts with a dot, such as `.git`.

::: info 🧭 Coverage keys in the file
In the file, the coverage keys only configure coverage, and `coverage: true` turns it on.
On the command line, any coverage flag turns it on by itself.
:::

## Project flags

`userArgv` adds flags of your own to the command line, as yargs options keyed by their name.
The file runs twice: the first run only reads `userArgv`, the command line is then parsed with those flags,
and the second run sees every flag on the global `$argv`.

```ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    userArgv: {
        target: { type: 'string', choices: [ 'local', 'staging' ], default: 'local', describe: 'Environment to test against' }
    },
    reporter: $argv.target === 'staging' ? 'junit' : 'default',
    timeout: $argv.target === 'staging' ? 30_000 : 5000
} satisfies xJetConfig;
```

```bash
xjet --target staging
```

- `--help` lists them under `user Options:`, after the `xJet Options:`.
- A flag that takes the name or an alias of an xJet flag, or `help` or `version`, is left out.
- In the first run `$argv` is empty and the console calls of the file print nothing, so read `$argv` with a fallback.
- `$argv` is typed with the xJet flags. A project flag reads as `unknown`, so narrow it, as `String($argv.target)` does.

## Build options

Each spec is bundled with [esbuild](https://esbuild.github.io/api/) before it runs, and `build` accepts any esbuild option.
The defaults target the running Node.js:

```ts
build: {
    platform: 'node',
    packages: 'bundle',
    target: [ `node${ process.versions.node }` ]
}
```

xJet sets the options that the runner depends on itself: `bundle`, `write: false`, `metafile`, `splitting: false`,
and an external `sourcemap`. Every spec is bundled in memory on each run, and nothing is cached between runs.
A spec that fails to build fails on its own, and the other specs still run.

```ts
export default {
    build: {
        external: [ 'sharp' ],             // load this package from node_modules at run time
        define: { __DEV__: 'true' },
        tsconfig: 'tsconfig.test.json'
    }
} satisfies xJetConfig;
```

`format` is `cjs` unless `build` sets it.
A CommonJS bundle runs as a script, which is what lets [`xJet.mock`](../mocks/mock) replace an imported function,
and what [remote runners](runners) run.
With `format: 'esm'`, a bundle is written to `node_modules/.cache/xjet` and imported from there, so it keeps `import.meta`,
but `xJet.mock` of a binding and remote runners need the default `cjs`.

::: info 🧩 Bundled or external
With the default `packages: 'bundle'`, packages are bundled into each spec, which keeps the specs independent of how `node_modules` resolves at run time.
Set `packages: 'external'` or list them in `external` to load them from `node_modules` instead, from the folder of the spec.
[`xJet.mock('id', ...)`](../mocks/mock#mocking-a-module-by-id) works in both cases.
:::

## A complete example

```ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    files: [ '**/*.spec.ts', '!test/fixtures/**' ],
    timeout: 5000,
    parallel: 4,
    randomize: true,
    reporter: process.env.CI ? 'junit' : 'default',
    outputFile: process.env.CI ? 'reports/junit.xml' : undefined,
    logLevel: 'warn',
    restoreMocks: true,
    coverage: Boolean(process.env.CI),
    coverageInclude: [ 'src/**' ],
    coverageReporters: [ 'text', 'lcov' ],
    coverageThreshold: { global: { lines: 90, functions: 90, branches: 80 } },
    build: {
        target: 'esnext'
    }
} satisfies xJetConfig;
```

## See also

- [CLI Options](cli)
- [Reporters](output)
- [Coverage](coverage)
- [Remote Runners](runners)
- [xBuild](https://remotex-labs.github.io/xBuild/), the remotex-labs build tool that reads its config file the same way
