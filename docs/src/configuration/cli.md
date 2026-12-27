# CLI Options

The `xjet` command runs your specs. Every flag sets the option of the same name in the
[configuration file](file), and a flag you type always wins over the file.

```bash
xjet [paths..] [options]
```

Positional arguments narrow the run to spec files, folders, or globs, and so do the values after `--`.
`xjet src/parser` runs only the specs inside `src/parser`, and `xjet "src/**/lexer*" '!src/legacy'` runs the matching specs
outside `src/legacy`.

## Options

| Flag | Value | Default | Description |
| --- | --- | --- | --- |
| `-c`, `--config` | file | `xJet/config.xjet.ts` | The config file, TypeScript or JavaScript, with a default export. |
| `--files` | globs | `**/*.test.ts`, `**/*.spec.ts` | Globs that make a file a spec, where a leading `!` leaves files out. Repeatable. |
| `-f`, `--filter` | regex | none | Run tests whose full name `describe > test` matches. Repeatable. |
| `-e`, `--exact` | name | none | Run the test or describe with exactly this full name. Repeatable. |
| `--changed` | | `false` | Run only the specs that uncommitted changes affect. See [Changed files](#changed-files). |
| `--changedSince` | ref | none | Run only the specs that the changes since a git ref affect, such as `main`. |
| `-r`, `--reporter` | name or path | `default` | `default`, `json`, `junit`, [`teamcity`](output#teamcity), or the path of a [reporter module](output#custom-reporters). |
| `-o`, `--outputFile` | file | stdout | Write the `json` or `junit` report to this file. |
| `-l`, `--logLevel` | level | `info` | `silent`, `error`, `warn`, `info`, or `debug`, in any case. |
| `-t`, `--timeout` | ms | `5000` | Default timeout of tests and hooks. |
| `-p`, `--parallel` | n | cores minus one | Suites that run at the same time, each in its own worker. |
| `-b`, `--bail` | | `false` | Stop the run at the first failed suite. |
| `-w`, `--watch` | | `false` | Rerun the affected suites when files change. See [Watch mode](#watch-mode). |
| `--debug` | | `false` | Debug the specs: inline source maps, no timeouts, one suite at a time. See [Debugging](#debugging). |
| `--runner` | name | all | Run the suites only on the [test runner](runners) with this name. A name that no runner has stops the run. |
| `-v`, `--verbose` | | `false` | List every test, and keep xJet, Node.js, and `node_modules` frames in stack traces. |
| `--noStackTrace` | | `false` | Leave the stack frames out of failures, keeping the message and the code frame, in every reporter. |
| `--randomize` | | `false` | Shuffle the test order inside each describe. |
| `--seed` | n | random | Seed of the shuffle. Implies `--randomize`. |
| `--clearMocks` | | `false` | Clear the calls of every mock before each test. |
| `--resetMocks` | | `false` | Reset every mock before each test. |
| `--restoreMocks` | | `false` | Restore every mock and stub before each test. |
| `-u`, `--updateSnapshot` | | `false` | Rewrite the [snapshots](../xjet-expect/snapshot) that do not match, instead of failing. |
| `--coverage`, `--co` | | `false` | Collect coverage, which needs `@remotex-labs/xjet-coverage`. See [Coverage](coverage). |
| `--coverageReporters`, `--cr` | names | `text` | Coverage reporters, by Jest's names. Repeatable, or joined by commas. |
| `--coverageDirectory`, `--cd` | folder | `coverage` | Folder that receives the coverage report files. |
| `--coverageAll`, `--ca` | | `false` | Also report the covered files that no spec imports, at 0%. |
| `--coverageInclude`, `--collectCoverageFrom` | globs | `**` | Files to report coverage for. Takes several globs, or repeat the flag. See [Choosing the files](coverage#choosing-the-files). |
| `--coverageExclude` | globs | none | Files to leave out of coverage, added to the [built-in excludes](coverage#what-is-always-left-out). Takes several globs, or repeat the flag. |
| `--coverageThreshold` | JSON | none | Coverage minimums, as Jest's `coverageThreshold`, such as `'{"global":{"lines":80}}'`. |
| `-h`, `--help` | | | Show the logo, the options under `xJet Options:` and `user Options:`, and usage examples. |
| `--version` | | | Show the installed version. |

Any coverage flag turns coverage on, so `xjet --cr html` or `xjet --coverageAll` needs no `--coverage` next to it.
`--no-coverage` still turns it off.

Repeatable flags take one value each time, `-f parser -f lexer`, or several values after one flag, `-f parser lexer`.
Since a list flag takes every value after it, put paths before list flags: `xjet src/a.spec.ts --cr text`.
A boolean flag can be turned off from the command line with its `--no-` form, such as `--no-bail`,
to override a config file that turns it on.
A flag given twice keeps its last value, and an unknown flag, or a value that is not one of the choices,
stops the run before it starts and exits with code `2`.

::: info 🧭 Parsing
The command line is parsed with [yargs](https://yargs.js.org/) in two passes, the same way [xBuild](https://remotex-labs.github.io/xBuild/) does.
`--config` is read first, so the config file loads and can add its own flags with [`userArgv`](file#project-flags),
then the full, strict parse runs.
:::

## Selecting tests

The full name of a test is the names of its describes and its own name joined with ` > `, such as `parser > numbers > reads %d`.

- `--filter` is a regular expression, unanchored, tested against the full name.
  `-f "numbers"` runs every test with `numbers` anywhere in its name, and several values run a test that matches any of them.
- `--exact` compares names literally, so `.each` titles and names with regex characters need no escaping.
  A name that stops at a describe selects every test inside it.
  The value is either a full name, `"parser > numbers"`, or a JSON array of names, `'["parser","numbers"]'`, for names that contain ` > `.

A test runs when it matches the `--filter` pattern or any `--exact` value. The tests that are not selected are reported as skipped.

```bash
xjet -f "^parser > "                   # every test in the parser describe
xjet -e "parser > reads %d"            # one test, literally, as an IDE would request it
xjet src/parser.spec.ts -e '["parser"]'
```

::: tip 🧭 IDE integrations
`--exact` exists for editors and test explorers. They already know the exact name path of the test that the user clicked,
and passing it as JSON avoids any escaping.
:::

### Changed files

`--changed` runs only the specs that your uncommitted work affects, and `--changedSince` the specs that the work since a git ref affects:

```bash
xjet --changed                 # staged, unstaged, and untracked files
xjet --changedSince main       # the commits after main, and the uncommitted files
xjet src/parser --changed      # combined with paths, only the affected specs inside src/parser
```

A spec runs when it changed itself, or when any file that it bundles changed, such as a source file it imports at any depth.
xJet reads that from the bundle of each spec, the same way [watch mode](#watch-mode) does, so the selection is exact rather than guessed from file names.
Files that `.gitignore` leaves out do not count.

The summary ends with `Ran the test suites that the changed files affect.`
In watch mode, only the first run is narrowed, and every later change reruns what it affects.
Outside a git repository, or with a ref that does not exist, the run stops before it starts and exits with code `2`.

## Watch mode

```bash
xjet --watch          # or -w, or watch: true in the config file
xjet src/parser -w    # watch only the specs in one folder
```

`--watch` runs the specs once and then stays open, the same way [xBuild](https://remotex-labs.github.io/xBuild/) watch mode does:

- A change to a spec, or to any file that a spec bundles, reruns that spec only, and a new spec file runs on its own.
- A change to the config file reloads it, applies the command-line flags over it again, and runs every spec.
- Changes inside `node_modules` and inside folders whose name starts with a dot, such as `.git`, are ignored.
- Each rerun clears the screen and says why it runs, such as `↻ 2 files changed`, then the default reporter prints the logo.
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

## Debugging

```bash
node --inspect-brk node_modules/@remotex-labs/xjet/dist/index.js src/parser.spec.ts    # attach, then continue
xjet src/parser.spec.ts --debug                                                        # with a debugger already attached
xjet --debug --runner sandbox                                                          # on a remote runner
```

`--debug` lets a debugger stop at breakpoints and `debugger` statements in your TypeScript sources:

- Each suite carries its source map inline, with the absolute paths of your files, so breakpoints bind where you set them.
- Tests and hooks never time out, so a test can stay paused at a breakpoint, and neither do [remote runners](runners).
- One suite runs at a time.

Locally, the spec runs in the main process instead of a worker, so a debugger attached to xJet with `--inspect`,
such as the Debug button of IntelliJ IDEA or VS Code, reaches it.
An attached inspector turns `--debug` on by itself for a run of one spec file, and `--no-debug` keeps it off.
A local debugged run takes one spec file and no watch mode, since the top-level names of a spec stay in the main process
once it ran: narrow it with a path, as `xjet src/parser.spec.ts --debug` does, and select tests with [`--exact`](#selecting-tests).

On a [remote runner](runners#debugging), attach the debugger to the environment that runs the suites,
and pick the runner with `--runner` when the config has several.

## Randomized order

`--randomize` shuffles the children of each describe before they run. The summary prints the seed that was used,
so a failing order can be replayed:

```bash
xjet --randomize          # Seed: 1830512274 (rerun with --seed 1830512274)
xjet --seed 1830512274    # the same order again
```

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Every suite passed, and every coverage threshold was met. |
| `1` | A test or suite failed, or a coverage threshold was missed. |
| `2` | The run could not start, such as for an unknown flag, an invalid value, a broken config file, or no spec file that matches. |

## Examples

```bash
xjet                                          # every spec in the project
xjet src/parser "src/**/lexer*.spec.ts"       # a folder and a glob
xjet -r junit -o reports/junit.xml            # JUnit XML for CI
xjet -u                                       # rewrite the snapshots that changed
xjet -p 1 -t 20000                            # one suite at a time, longer timeout
xjet --co --bail                              # coverage, stop on the first failure
xjet --cr html,text --cd reports/coverage     # coverage written as HTML and printed as a table
xjet -l debug -v                              # every log and every frame
```

## See also

- [Configuration File](file)
- [Reporters](output)
- [Coverage](coverage)
- [Log](../log)
