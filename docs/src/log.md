# Log

Output that a spec writes is captured and printed under its suite, with the name of the test that wrote it and the
source line it came from. Both `console` and the `xJet` log functions are captured, so logs from the code under test
show up in the right place too.

```ts
test('parses the header', () => {
    const header = parse(input);
    xJet.debug('header:', header);   // printed only with --logLevel debug
    console.warn('deprecated field'); // printed at the warn level
    expect(header.version).toBe(2);
});
```

## Functions

| Function | Level | Same as |
| --- | --- | --- |
| `xJet.log(...args)` | `info` | `console.log` |
| `xJet.info(...args)` | `info` | `console.info` |
| `xJet.warn(...args)` | `warn` | `console.warn` |
| `xJet.error(...args)` | `error` | `console.error` |
| `xJet.debug(...args)` | `debug` | `console.debug`, `console.trace` |

Every function takes any number of values and formats them as `console.log` would.

## Levels

[`logLevel`](configuration/file#options) sets the least severe level that is printed. The default is `info`.

| `logLevel` | Prints |
| --- | --- |
| `silent` | nothing |
| `error` | `error` |
| `warn` | `error`, `warn` |
| `info` | `error`, `warn`, `info` |
| `debug` | everything |

```bash
xjet --logLevel debug
```

The value is case-insensitive, so the 1.x spelling `Debug` still works.

## Where logs go

The [default reporter](configuration/output#default) prints a suite's logs when the suite finishes, each with its level,
the full name of the test that was running, and the source location mapped to TypeScript.
A log written in a `beforeAll` or `afterAll` hook carries the name of its describe, and one written at the top of the spec has an empty name.

What a spec writes straight to `process.stdout` or `process.stderr` becomes a log of its suite too,
at the `info` and `warn` levels, with an empty name and no location.
It prints in the suite's block like any log, so it never draws over the live report, and `--logLevel` filters it.
A local [debugged](configuration/cli#debugging) run executes the spec in the main process, where these writes go straight to the terminal,
while its `console` calls still become logs.

The [`teamcity` reporter](configuration/output#teamcity) attaches each log of a running test to that test, as its output in the IDE.
The `json` reporter includes the logs in each suite's `logs` array, and a [custom reporter](configuration/output#custom-reporters)
receives each line through its `log(source, entry)` method.

## See also

- [CLI Options](configuration/cli)
- [Reporters](configuration/output)
- [Getting Started](guide)
