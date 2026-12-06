# Coverage

xJet collects code coverage from V8 without any external library. Each worker records precise block coverage while its
suite runs, the host maps it through the bundle's source map back to your TypeScript, and the results of all suites are
merged into one report of lines, functions, and branches.

```bash
xjet --coverage
```

```text
File                 │  % Lines │  % Funcs │ % Branch │ Uncovered lines
─────────────────────┼──────────┼──────────┼──────────┼─────────────────
src/math.ts          │   100.00 │   100.00 │   100.00 │
src/parser.ts        │    91.30 │    87.50 │    80.00 │ 42-45, 61
─────────────────────┼──────────┼──────────┼──────────┼─────────────────
All files            │    94.12 │    90.91 │    85.71 │
```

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
        reporters: [ 'text', 'lcov' ],
        thresholds: { lines: 90, functions: 90, branches: 80 }
    }
} satisfies xJetConfig;
```

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `false` | Whether to collect coverage. `--coverage` sets it. |
| `include` | `Array<string \| RegExp>` | `[ '**' ]` | Source files to report, as globs or regular expressions relative to the project. |
| `exclude` | `Array<string \| RegExp>` | specs and `node_modules` | Source files to leave out. Setting it replaces the default list. |
| `reporters` | `Array<'text' \| 'lcov' \| 'json'>` | `[ 'text' ]` | The report formats. |
| `directory` | `string` | `'coverage'` | Folder that receives the `lcov` and `json` reports. |
| `thresholds` | `{ lines?, functions?, branches? }` | none | Minimum percentages; the run fails below them. |

## Reports

| Reporter | Output |
| --- | --- |
| `text` | The table above, printed after the run, with the uncovered line ranges of each file. |
| `lcov` | `<directory>/lcov.info`, the format Codecov, Coveralls, and editor plugins read. |
| `json` | `<directory>/coverage.json`: the totals, and per file the metrics, the hit count of every line, and the functions and branches. |

## Thresholds

When a percentage of the whole run falls below its threshold, xJet prints which one failed and exits with code `1`,
even if every test passed.

```ts
coverage: {
    enabled: true,
    thresholds: { lines: 90, branches: 75 }
}
```

## What is reported

Only source files that were bundled into at least one spec appear in the report, since coverage comes from the code
that actually ran. A file that no spec imports is not listed as 0%.
Packages loaded from `node_modules` and files outside the project are never reported.

::: info 🗺️ Source maps
The mapping from the bundled script back to each source file is done with
[xMap](https://remotex-labs.github.io/xMap/), the same library that maps stack traces.
:::

## See also

- [CLI Options](cli)
- [Configuration File](file)
- [Reporters](output)
