# Configuration File

A config file sets the options of every run in one place. xJet reads `xJet/config.xjet.ts` from the project root by default;
pass another path with `-c` / `--config`. The file may be TypeScript or JavaScript and must default-export the options.

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    files: [ 'src/**/*.spec.ts' ],
    timeout: 10_000,
    coverage: {
        enabled: true,
        reporters: [ 'text', 'lcov' ],
        thresholds: { lines: 90 }
    }
} satisfies xJetConfig;
```

The file is bundled with esbuild and imported, so it can import other modules and read `process.env` like any script.
A missing file is not an error; xJet then runs with the defaults and the flags.

## Precedence

The defaults come first, then the config file, then the [command line](cli), each overriding the one before key by key.
Three keys merge differently:

- `exclude` adds to the defaults instead of replacing them, so `node_modules` and `.git` stay excluded.
- `build` merges one level deep, so setting `build.external` keeps the default `platform`.
- `coverage` merges one level deep, and `coverage: true` turns it on with the default settings.

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `files` | `Array<string \| RegExp>` | `[ '**/*.test.ts', '**/*.spec.ts' ]` | Patterns that make a file a spec, matched against the path relative to the project. |
| `exclude` | `Array<string \| RegExp>` | `node_modules`, `.git` | Files and folders to skip; added to the defaults. A plain path also skips everything inside it. |
| `suites` | `Array<string>` | `[]` | Spec paths, folders, or globs that narrow the run. |
| `filter` | `Array<string>` | `[]` | Regular expressions that a test's full name must match. See [Selecting tests](cli#selecting-tests). |
| `exact` | `Array<Array<string>>` | `[]` | Exact name paths to run, such as `[ [ 'parser', 'reads %d' ] ]`. |
| `timeout` | `number` | `5000` | Default timeout of tests and hooks, in milliseconds. |
| `parallel` | `number` | cores minus one | Suites that run at the same time, each in its own worker thread. |
| `bail` | `boolean` | `false` | Stop the run at the first failed suite. |
| `watch` | `boolean` | `false` | Rerun the affected suites when a file changes. |
| `randomize` | `boolean` | `false` | Shuffle the test order inside each describe. |
| `seed` | `number` | random | Seed of the shuffle, to reproduce an order. |
| `reporter` | `string` | `'default'` | `'default'`, `'json'`, `'junit'`, or the path of a [reporter module](output). |
| `outputFile` | `string` | stdout | File that receives the `json` or `junit` report. |
| `logLevel` | `'silent' \| 'error' \| 'warn' \| 'info' \| 'debug'` | `'info'` | Least severe [log](../log) level that is printed. |
| `verbose` | `boolean` | `false` | List every test and keep xJet, Node.js, and `node_modules` frames in stack traces. |
| `clearMocks` | `boolean` | `false` | Clear the calls of every mock before each test. |
| `resetMocks` | `boolean` | `false` | Reset every mock before each test. |
| `restoreMocks` | `boolean` | `false` | Restore every mock and stub before each test. |
| `coverage` | `boolean \| CoverageOptions` | off | Coverage settings. See [Coverage](coverage). |
| `build` | esbuild `BuildOptions` | see below | Options for bundling the specs. |
| `testRunners` | `Array<TestRunnerInterface>` | none | Run the suites on remote environments instead of local workers. See [Remote Runners](runners). |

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

xJet always sets `bundle`, `write`, `format: 'cjs'`, `sourcemap`, and `metafile` itself, since the runner depends on them.
The bundles are written to `node_modules/.cache/xjet` and reused until one of their inputs changes.

```ts
export default {
    build: {
        external: [ 'sharp' ],             // load this package from node_modules at run time
        define: { __DEV__: 'true' },
        tsconfig: 'tsconfig.test.json'
    }
} satisfies xJetConfig;
```

::: info 🧩 Bundled or external
With the default `packages: 'bundle'`, packages are bundled into each spec, which keeps the specs independent of how `node_modules` resolves at run time.
Set `packages: 'external'` or list them in `external` to load them from `node_modules` instead.
[`xJet.mock('id', ...)`](../mocks/mock#mocking-a-module-by-id) works in both cases.
:::

## A complete example

```ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    files: [ '**/*.spec.ts' ],
    exclude: [ 'test/fixtures' ],
    timeout: 5000,
    parallel: 4,
    bail: false,
    randomize: true,
    reporter: process.env.CI ? 'junit' : 'default',
    outputFile: process.env.CI ? 'reports/junit.xml' : undefined,
    logLevel: 'warn',
    restoreMocks: true,
    coverage: {
        enabled: true,
        include: [ 'src/**' ],
        reporters: [ 'text', 'lcov' ],
        thresholds: { lines: 90, functions: 90, branches: 80 }
    },
    build: {
        target: 'esnext'
    }
} satisfies xJetConfig;
```

::: warning 🗄️ Removed in 2.0
`userArgv` is no longer read; it is documented in the [1.5 configuration file](/v1.5.x/configuration/file).
`testRunners` is still read, with a JSON protocol in place of the 1.x packets; see [Remote Runners](runners).
:::

## See also

- [CLI Options](cli)
- [Reporters](output)
- [Coverage](coverage)
- [xBuild](https://remotex-labs.github.io/xBuild/), the remotex-labs build tool that also wraps esbuild
