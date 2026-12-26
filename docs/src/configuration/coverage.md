# Coverage

Coverage comes from [xJet-coverage](https://remotex-labs.github.io/xJet-coverage/), a package you install next to xJet.
With coverage on, the build adds small counters to each source file that coverage includes, and the code counts its own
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
xJet loads the package only for a run with coverage, and without it, the run stops with the command that installs it.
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

Coverage is set with flat keys, under Jest's names, in the config file and on the command line alike.

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    coverage: true,
    coverageInclude: [ 'src/**', 'lib/**' ],
    coverageExclude: [ 'src/generated/**', '**/*.stories.ts' ],
    coverageReporters: [ [ 'text', { skipFull: true } ], 'json', 'lcov', 'cobertura' ],
    coverageDirectory: 'reports/coverage',
    coverageThreshold: { global: { lines: 90, branches: 80 }, './src/core/': { lines: 100 } }
} satisfies xJetConfig;
```

| Option | Flag | Default | Description |
| --- | --- | --- | --- |
| `coverage` | `--coverage`, `--co` | `false` | Whether to collect coverage. |
| `coverageInclude` | `--coverageInclude`, `--collectCoverageFrom` | `[ '**' ]` | Globs of the files to report. See [Choosing the files](#choosing-the-files). |
| `coverageExclude` | `--coverageExclude` | `[]` | Globs of the files to leave out, added to the [built-in excludes](#what-is-always-left-out). See [Choosing the files](#choosing-the-files). |
| `coverageReporters` | `--coverageReporters`, `--cr` | `[ 'text' ]` | The reporters, by name or as `[ name, options ]`. See [Reports](#reports). |
| `coverageDirectory` | `--coverageDirectory`, `--cd` | `'coverage'` | Folder that receives the report files. |
| `coverageAll` | `--coverageAll`, `--ca` | `false` | Also report the covered files that no spec imports, at 0%. |
| `coverageThreshold` | `--coverageThreshold` | none | Minimums that fail the run. See [Thresholds](#thresholds). |

On the command line, any of these flags turns coverage on by itself, and `--no-coverage` turns it off.
In the config file, the other keys only configure coverage, and `coverage: true` turns it on.

```bash
xjet --cr text-summary cobertura --cd reports/coverage
xjet --coverageInclude 'src/**' 'lib/**' --coverageExclude 'src/legacy/**'
xjet --coverageAll --coverageExclude 'scripts/**' --coverageExclude 'server.js'
```

## Choosing the files

Two lists of globs decide which files the report covers:

- `coverageInclude` names the files to report. The default `[ '**' ]` takes every file of the project.
- `coverageExclude` names the files to leave out, on top of the [built-in excludes](#what-is-always-left-out).
- A glob of [`files`](file#options) that starts with `!` leaves its files out of coverage as well as out of the spec search.

A file is reported when it matches at least one glob of `coverageInclude` and no glob of either exclude list.
An exclude always wins, so a file that both lists match stays out.
By default the report shows only the files that the specs import. Add [`coverageAll`](#configuration)
to also list the included files that no spec imports, at 0%.

Each glob matches the path of a file relative to the project folder, with `/` separators on every platform,
such as `src/services/user.service.ts`.
Do not start a glob with `./` or `/`.

| Pattern | Matches | Example |
| --- | --- | --- |
| `*` | Any characters in one folder or file name | `src/*.ts` matches `src/a.ts`, not `src/x/a.ts` |
| `**` | Any number of folders, none included | `src/**` matches `src/a.ts` and `src/x/y/a.ts` |
| `?` | One character | `src/?.ts` matches `src/a.ts`, not `src/ab.ts` |
| `[ab]` | One of the listed characters | `src/[ab].ts` matches `src/a.ts` and `src/b.ts` |
| `{a,b}` | One of the listed alternatives | `src/{core,api}/**` matches `src/core/` and `src/api/` |
| `src` | A bare folder name, which covers every file below it | `src` matches `src/a.ts` |

### Several globs

Both options take as many globs as you need.
In the config file, give a list:

```ts
// xJet/config.xjet.ts
import type { xJetConfig } from '@remotex-labs/xjet';

export default {
    coverage: true,
    coverageInclude: [ 'src/**', 'lib/**/*.{ts,tsx}' ],
    coverageExclude: [ 'src/generated/**', '**/*.stories.ts', 'src/main.ts' ]
} satisfies xJetConfig;
```

On the command line, list the globs after the flag, repeat the flag, or mix both.
Quote each glob, so the shell passes it to xJet instead of expanding it:

```bash
xjet --coverageInclude 'src/**' 'lib/**'
xjet --coverageExclude 'src/generated/**' --coverageExclude 'scripts/**'
```

The flags replace the lists of the config file, and the built-in excludes still apply.
xJet does not split a glob on commas, so a brace pattern such as `src/{core,api}/**` works as written.
A leading `!` has no special meaning, so leave a file out with `coverageExclude` rather than `'!src/legacy/**'`.

### Examples

| Goal | Settings |
| --- | --- |
| Report only `src` | `coverageInclude: [ 'src/**' ]` |
| Report `src` and `lib` | `coverageInclude: [ 'src/**', 'lib/**' ]` |
| Leave out generated code | `coverageExclude: [ 'src/generated/**' ]` |
| Leave out one file | `coverageExclude: [ 'src/main.ts' ]` |
| Leave out a file type everywhere | `coverageExclude: [ '**/*.stories.ts' ]` |
| Report only TypeScript | `coverageInclude: [ 'src/**/*.ts' ]` |
| List untested files of `src` at 0% | `coverageInclude: [ 'src/**' ], coverageAll: true` |

### Excludes of the spec search

A folder that the spec search leaves out with a `!` glob of `files` is left out of coverage too,
so test fixtures or a legacy folder never show up in the report:

```ts
export default {
    files: [ '**/*.spec.ts', '!test/fixtures/**' ], // no spec runs from test/fixtures, and no file there is reported
    coverage: true
} satisfies xJetConfig;
```

Only the `!` globs carry over. The other globs of `files` name spec files,
which coverage [always leaves out](#what-is-always-left-out).
The `!` paths typed after `xjet` on the command line pick the specs of one run and do not change coverage.

::: info 🔁 Coming from Jest
Jest's `collectCoverageFrom` is an alias of `coverageInclude`, in the config file and on the command line.
Move its `!` globs to `coverageExclude` without the `!`.
:::

### What is always left out

These files never count, whatever `coverageInclude` names.
A project lists only its own folders in `coverageExclude`, and cannot turn these off:

| Glob | Files |
| --- | --- |
| `**/node_modules/**` | Dependencies |
| `dist/**`, `coverage/**` | Build output and the coverage report |
| `xJet/**` | The folder of the xJet config file |
| `**/*.spec.*`, `**/*.test.*` | Specs and tests |
| `**/*.d.ts` | Type declarations |
| `**/*.config.*`, `**/config.*` | Config files, such as `eslint.config.mjs` and `config.xbuild.ts` |

::: tip 🗂️ Narrow coverageInclude with coverageAll
`coverageAll` lists every included file that no spec imports, at 0%.
With the default `[ '**' ]`, that is every script of the project outside the built-in excludes,
so name your source folders, as `coverageInclude: [ 'src/**' ]` does, or leave scripts out with `coverageExclude`.
:::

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
coverageReporters: [ [ 'text', { skipFull: true } ], [ 'json', { file: 'coverage.json' } ], [ 'html', { subdir: 'html' } ] ]
```

### Showing coverage in WebStorm

WebStorm and the other JetBrains IDEs color covered and uncovered lines from these files.
Run xJet with `--cr json` or `--cr lcov`, then open **Run | Show Coverage Data**, add `coverage/coverage-final.json` (or `coverage/lcov.info`),
and select it. The editor gutter then marks every line by its hit count.

## Thresholds

When coverage falls below a threshold, xJet prints which one failed and exits with code `1`, even if every test passed.
Thresholds work as Jest's `coverageThreshold` does:

```ts
coverageThreshold: {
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
The messages read as Jest's:

```text
Coverage: "global" coverage threshold for lines (90%) not met: 85.71%
Coverage: Uncovered count for statements (12) exceeds "global" threshold (10)
Coverage: Coverage data for ./src/legacy/ was not found.
```

## What is reported

Without `coverageAll`, only the source files that were bundled into at least one spec appear in the report,
since coverage comes from the code that actually ran.
With it, the covered files that no spec imports are added at 0%.
The helpers that esbuild adds to a bundle, such as module wrappers and export getters, are not counted as functions.
A coverage run builds without tree shaking, unless `build.treeShaking` sets it,
so an exported function that no spec imports still counts, as uncovered, as in Jest.
Packages loaded from `node_modules` and files outside the project are never reported.
A line counts as often as the most-run statement that starts on it, and `statements` reports the same numbers as `lines`.
Branches count each arm on its own: both sides of an `if` (a missing `else` included), of `? :`, and of `&&`, `||`,
and `??`, and each `case` of a `switch`. Error locations stay exact with coverage on, since the counters carry their own
source map back to your code.

The text reports print to stdout after the run with the `default` reporter.
With `json`, `junit`, or a custom reporter they print to stderr, so stdout keeps only that report.

When nothing was collected, xJet prints why and writes no report files rather than empty ones:

| Note | Cause |
| --- | --- |
| `Coverage was not collected: no source file that the specs import matches coverageInclude.` | `coverageInclude` matches none of the imported files, or `coverageExclude` leaves them all out. |

Each suite sends its counters back, with the source positions they count, in one event before it ends,
from a local worker and from a [remote runner](runners) alike. A suite that runs on several runners counts once per runner.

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
