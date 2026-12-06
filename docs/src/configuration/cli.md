# CLI Options

The `xjet` command runs your specs. Every flag sets the option of the same name in the
[configuration file](file), and a flag always wins over the file.

```bash
xjet [paths..] [options]
```

Positional arguments are spec files, folders, or globs that narrow the run, the same as `--suites`.
`xjet src/parser` runs only the specs inside `src/parser`.

## Options

| Flag | Value | Default | Description |
| --- | --- | --- | --- |
| `-c`, `--config` | file | `xJet/config.xjet.ts` | The config file, TypeScript or JavaScript, with a default export. |
| `--files` | glob | `**/*.test.ts`, `**/*.spec.ts` | Patterns that make a file a spec. Repeatable. |
| `-s`, `--suites` | path or glob | all specs | Spec files, folders, or globs to run. Repeatable. |
| `-f`, `--filter` | regex | none | Run tests whose full name `describe > test` matches. Repeatable. |
| `-e`, `--exact` | name | none | Run the test or describe with exactly this full name. Repeatable. |
| `-r`, `--reporter` | name or path | `default` | `default`, `json`, `junit`, or the path of a [reporter module](output#custom-reporters). |
| `--outputFile` | file | stdout | Write the `json` or `junit` report to this file. |
| `-l`, `--logLevel` | level | `info` | `silent`, `error`, `warn`, `info`, or `debug`, in any case. |
| `-t`, `--timeout` | ms | `5000` | Default timeout of tests and hooks. |
| `-p`, `--parallel` | n | cores minus one | Suites that run at the same time, each in its own worker. |
| `-b`, `--bail` | | `false` | Stop the run at the first failed suite. |
| `-w`, `--watch` | | `false` | Rerun affected suites when files change. |
| `-v`, `--verbose` | | `false` | List every test, and keep xJet, Node.js, and `node_modules` frames in stack traces. |
| `--coverage`, `--collectCoverage` | | `false` | Collect coverage and write the coverage reports; needs `@remotex-labs/xjet-coverage`. See [Coverage](coverage). |
| `--coverageDirectory` | folder | `coverage` | Folder that receives the coverage report files. |
| `--coverageReporters` | names | `clover json lcov text` | Coverage reporters, by Jest's names. Repeatable. |
| `--collectCoverageFrom` | globs | all imported sources | Files to report coverage for; a leading `!` leaves files out. Repeatable. |
| `--coveragePathIgnorePatterns` | regexes | specs, `node_modules` | Files to leave out of coverage. Repeatable. |
| `--coverageThreshold` | JSON | none | Coverage minimums, as Jest's `coverageThreshold`, such as `'{"global":{"lines":80}}'`. |
| `--randomize` | | `false` | Shuffle the test order inside each describe. |
| `--seed` | n | random | Seed of the shuffle. Implies `--randomize`. |
| `--clearMocks` | | `false` | Clear the calls of every mock before each test. |
| `--resetMocks` | | `false` | Reset every mock before each test. |
| `--restoreMocks` | | `false` | Restore every mock and stub before each test. |
| `-h`, `--help` | | | Show the options, grouped under `xJet Options:`, with usage examples. |
| `--version` | | | Show the installed version. |

Repeatable flags are given once per value, `-f parser -f lexer`, or with several values after one flag, `-f parser lexer`.
Since a list flag takes every value after it, put paths before list flags: `xjet src/a.spec.ts --coverageReporters text`.
A boolean flag can be turned off from the command line with its `--no-` form, such as `--no-bail`, to override a config file that turns it on.
An unknown flag, or a value that is not one of the choices, stops the run before it starts and exits with code `2`.

::: info 🧭 Parsing
The command line is parsed with [yargs](https://yargs.js.org/) in two passes, the same way [xBuild](https://remotex-labs.github.io/xBuild/) does:
`--config` is read first, so the config file loads before anything else, then the full, strict parse runs.
:::

## Selecting tests

The full name of a test is the names of its describes and its own name joined with ` > `, such as `parser > numbers > reads %d`.

- `--filter` is a regular expression, unanchored, tested against the full name. `-f "numbers"` runs every test with `numbers` anywhere in its name.
- `--exact` compares names literally, so `.each` titles and names with regex characters need no escaping.
  A name that stops at a describe selects every test inside it.
  The value is either a full name, `"parser > numbers"`, or a JSON array of names, `'["parser","numbers"]'`, for names that contain ` > `.

A test runs when it matches any `--filter` or any `--exact` value. Tests that are not selected are reported as skipped.

```bash
xjet -f "^parser > "                   # every test in the parser describe
xjet -e "parser > reads %d"            # one test, literally, as an IDE would request it
xjet src/parser.spec.ts -e '["parser"]'
```

::: tip 🧭 IDE integrations
`--exact` exists for editors and test explorers. They already know the exact name path of the test the user clicked,
and passing it as JSON avoids any escaping.
:::

## Watch mode

```bash
xjet --watch          # or -w, or watch: true in the config file
xjet src/parser -w    # watch only the specs in one folder
```

`--watch` runs the specs once and then stays open, the same way [xBuild](https://remotex-labs.github.io/xBuild/) watch mode does:

- A change to a spec, or to any file that a spec bundles, reruns that spec only, and a new spec file runs on its own.
- A change to the config file reloads it, applies the command-line flags over it again, and runs every spec.
- Each rerun clears the screen and says why it runs, such as `↻ 2 files changed`.
- Runs never overlap. A change during a run waits for the run to finish.

After every run a status line shows whether the last results pass, such as `◌ watching · 1 failing · press h for shortcuts`.
On a terminal, single keys drive it without Enter:

| Key | Action |
| --- | --- |
| `h` | Show the shortcuts. |
| `a` | Run every spec. |
| `f` | Rerun only the specs that failed. |
| `r` | Reload the config file and run every spec. |
| `v` | Toggle [`--verbose`](#options) for the next runs. |
| `c` | Clear the screen. |
| `q`, `Ctrl+C` | Quit, with exit code `0` when the last results pass and `1` otherwise. |

When the output is not a terminal, keys are off and watch mode only reruns on changes.

## Randomized order

`--randomize` shuffles the children of each describe before they run. The summary prints the seed that was used,
so a failing order can be replayed:

```bash
xjet --randomize          # Seed: 1830512274
xjet --seed 1830512274    # the same order again
```

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Every suite passed. |
| `1` | A test or suite failed, a coverage threshold was missed, or no spec file was found. |
| `2` | The run could not start, such as for an unknown flag, a non-numeric value, or a broken config file. |

## Examples

```bash
xjet                                          # every spec in the project
xjet src/parser "src/**/lexer*.spec.ts"       # a folder and a glob
xjet -r junit --outputFile reports/junit.xml  # JUnit XML for CI
xjet -p 1 -t 20000                            # one suite at a time, longer timeout
xjet --coverage --bail                        # coverage, stop on the first failure
xjet -l debug -v                              # every log and every frame
```

## See also

- [Configuration File](file)
- [Reporters](output)
- [Coverage](coverage)
- [Log](../log)
