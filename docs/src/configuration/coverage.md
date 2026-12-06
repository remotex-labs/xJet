# Coverage

Coverage comes from [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/), a package you install next to xJet.
With `--coverage`, the build adds small counters to each source file that coverage includes, and the code counts its own
statements, functions, and branches as the suite runs. The counters are plain JavaScript, so coverage works on any engine:
local workers and [remote runners](runners) alike. Each suite sends its counts back when it ends, and the results of all
suites are merged. The table, the reporters, the settings, and the thresholds follow Jest, so a Jest setup carries over.

::: code-group

```bash [npm]
npm install -D @remotex-labs/xjet-coverage
```

```bash [pnpm]
pnpm add -D @remotex-labs/xjet-coverage
```

:::

```bash
xjet --coverage
```

::: info 📦 Why a separate package
The instrumenter parses your code with [oxc](https://oxc.rs/docs/guide/usage/parser), a native parser, so it ships a binary
for each platform. Keeping it in its own package means a project that never collects coverage never downloads it.
xJet loads the package only for a run with coverage, and without it, `--coverage` stops with the command that installs it.
:::

```text
---------------------|---------|----------|---------|---------|-------------------
File                 | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
---------------------|---------|----------|---------|---------|-------------------
All files            |    95.1 |    86.25 |   91.42 |    95.1 |
 src/components      |    89.9 |    86.66 |   85.71 |    89.9 |
  ansi.component.ts  |      68 |      100 |   33.33 |      68 | 17-19,21-22,42-44
  xterm.component.ts |   96.42 |    86.66 |     100 |   96.42 | 303-304,317
 src/services        |   96.19 |       86 |   95.23 |   96.19 |
  ast.service.ts     |     100 |    88.88 |     100 |     100 |
---------------------|---------|----------|---------|---------|-------------------
```

Each percentage is green from 80, yellow from 50, and red below, as Istanbul colors them.

## Configuration

Turn coverage on with `--coverage`, with `coverage: true`, or with an object that sets any of the options below.
The object merges one level deep with the defaults, so you only write what you change.

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    coverage: {
        enabled: true,
        include: [ 'src/**' ],
        exclude: [ 'src/**/*.spec.ts', 'src/generated/**' ],
        reporters: [ [ 'text', { skipFull: true } ], 'json', 'lcov', 'cobertura' ],
        directory: 'reports/coverage',
        thresholds: { global: { lines: 90, branches: 80 }, './src/core/': { lines: 100 } }
    }
} satisfies xJetConfig;
```

| Option | Jest name | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `collectCoverage` | `false` | Whether to collect coverage. `--coverage` sets it. |
| `include` | `collectCoverageFrom` | `[ '**' ]` | Source files to report, as globs or regular expressions relative to the project. |
| `exclude` | `coveragePathIgnorePatterns` | specs and `node_modules` | Source files to leave out. |
| `reporters` | `coverageReporters` | `[ 'clover', 'json', 'lcov', 'text' ]` | The reporters, by name or as `[ name, options ]`. See [Reports](#reports). |
| `directory` | `coverageDirectory` | `'coverage'` | Folder that receives the report files. |
| `thresholds` | `coverageThreshold` | none | Minimums that fail the run. See [Thresholds](#thresholds). |

### Jest names

Every option also works under its Jest name, at the top of the config file and on the command line,
so a Jest configuration carries over. A Jest name wins over the matching `coverage` key.

```ts
export default {
    collectCoverage: true,
    coverageDirectory: 'reports/coverage',
    coverageReporters: [ 'text-summary', 'cobertura' ],
    collectCoverageFrom: [ 'src/**/*.ts', '!src/**/*.d.ts' ],
    coveragePathIgnorePatterns: [ '/generated/' ],
    coverageThreshold: { global: { lines: 80 } }
} satisfies xJetConfig;
```

```bash
xjet --coverage --coverageReporters text-summary cobertura --coverageDirectory reports/coverage
xjet --coverage --collectCoverageFrom 'src/**' '!src/legacy/**' --coverageThreshold '{"global":{"lines":80}}'
```

`collectCoverageFrom` entries that start with `!` leave files out, and `coveragePathIgnorePatterns` entries are regular
expressions tested against each path, as in Jest. Both add to the default exclusions, so specs and `node_modules` stay out.

## Reports

The reporters and the files they write match Jest's, so any tool that reads Jest coverage reads xJet's.

| Reporter | Output |
| --- | --- |
| `text` | The table above, printed after the run. |
| `text-summary` | The four totals, statements, branches, functions, and lines, printed after the run. |
| `text-lcov` | The LCOV data, printed. |
| `teamcity` | TeamCity service messages with the totals, printed into the build log. |
| `json` | `coverage-final.json` in the Istanbul format, with the statement, function, and branch maps of every file. |
| `json-summary` | `coverage-summary.json`: the totals and the metrics of every file. |
| `lcov` | `lcov.info`, and an HTML report in `lcov-report/`. |
| `lcovonly` | `lcov.info` only. |
| `html` | An HTML report: `index.html` with every folder and file, and a page per file with its lines marked. |
| `clover` | `clover.xml`, with one package per folder. |
| `cobertura` | `cobertura-coverage.xml`, which GitLab and Azure DevOps read for merge request coverage. |
| `none` | Nothing. |

Every file goes to the coverage directory, created only when a reporter writes to it.
A reporter given as `[ name, options ]` takes these options:

| Option | Reporters | Description |
| --- | --- | --- |
| `file` | all | The file name inside the coverage directory; a printed reporter then writes to this file instead. |
| `subdir` | `html`, `lcov` | The folder of the HTML report inside the coverage directory. |
| `skipFull` | `text` | Leave out the files whose every metric is 100%. |
| `skipEmpty` | `text`, `html` | Leave out the files that have nothing to cover. |
| `maxCols` | `text` | The widest the table may be, the terminal width by default. |

```ts
reporters: [ [ 'text', { skipFull: true } ], [ 'json', { file: 'coverage.json' } ], [ 'html', { subdir: 'html' } ] ]
```

### Showing coverage in WebStorm

WebStorm and the other JetBrains IDEs color covered and uncovered lines from these files.
Run xJet with `--coverage`, then open **Run | Show Coverage Data**, add `coverage/coverage-final.json` (or `coverage/lcov.info`),
and select it. The editor gutter then marks every line by its hit count.

## Thresholds

When coverage falls below a threshold, xJet prints which one failed and exits with code `1`, even if every test passed.
Thresholds work as Jest's `coverageThreshold` does:

```ts
thresholds: {
    global: { lines: 90, branches: 80, statements: -10 },
    './src/core/': { lines: 100 },
    './src/parser.ts': { functions: 100 },
    '**/*.service.ts': { branches: 70 }
}
```

| Key | Checks |
| --- | --- |
| `global` | Every file that no other key took, together. |
| A folder or file path | The files of that folder, or that file, together; they leave `global`. |
| A glob | Each matching file on its own; they leave `global`. |

A positive number is the lowest percentage, and a negative number the most items that may stay uncovered.
A single set of minimums, such as `{ lines: 90 }`, is the same as `{ global: { lines: 90 } }`.
The messages read as Jest's:

```text
Coverage: "global" coverage threshold for lines (90%) not met: 85.71%
Coverage: Uncovered count for statements (12) exceeds "global" threshold (10)
Coverage: Coverage data for ./src/legacy/ was not found.
```

## What is reported

Only source files that were bundled into at least one spec appear in the report, since coverage comes from the code
that actually ran. A file that no spec imports is not listed as 0%.
The helpers that esbuild adds to a bundle, such as module wrappers and export getters, are not counted as functions.
A coverage run builds without tree shaking, so an exported function that no spec imports still counts, as uncovered, as in Jest.
Packages loaded from `node_modules` and files outside the project are never reported.
A line counts as often as the most-run statement that starts on it, and `statements` reports the same numbers as `lines`.
Branches count each arm on its own: both sides of an `if` (a missing `else` included), of `? :`, and of `&&`, `||`,
and `??`, and each `case` of a `switch`. Error locations stay exact with coverage on, since the counters carry their own
source map back to your code.

When nothing was collected, xJet prints why and writes no report files rather than empty ones:

| Note | Cause |
| --- | --- |
| `Coverage was not collected: no source file that the specs import matches ...` | `include` or `collectCoverageFrom` matches none of the imported files. |

::: info 🗺️ How the counters are added
Where each counter goes, how the counts travel back from a runner, and how they become lines, functions, and branches is
explained in [How it works](https://remotex-labs.github.io/xJet-coverage/how-it-works) of xJet-coverage.
:::

## See also

- [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/)
- [CLI Options](cli)
- [Configuration File](file)
- [Reporters](output)
- [Remote Runners](runners)
