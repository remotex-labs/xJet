# CLI Options

The `xjet` command runs your specs. Every flag sets the option of the same name in the
[configuration file](file), and a flag always wins over the file.

```bash
xjet [options] [paths or globs...]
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
| `--coverage` | | `false` | Collect V8 coverage and report it. See [Coverage](coverage). |
| `--randomize` | | `false` | Shuffle the test order inside each describe. |
| `--seed` | n | random | Seed of the shuffle. Implies `--randomize`. |
| `--clearMocks` | | `false` | Clear the calls of every mock before each test. |
| `--resetMocks` | | `false` | Reset every mock before each test. |
| `--restoreMocks` | | `false` | Restore every mock and stub before each test. |
| `-h`, `--help` | | | Show the help text. |
| `--version` | | | Show the installed version. |

Repeatable flags are given once per value: `-f parser -f lexer`.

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

`--watch` runs the specs once and then stays open. When a file changes, xJet reruns only the specs whose bundled inputs
include that file, and a newly created spec file runs on its own. Press `Ctrl+C` to stop.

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
