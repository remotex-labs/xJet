# Release Notes

::: warning 🗄️ Archived version
These are the notes for an archived version. See the [current release notes](/release) for the supported line.
The 1.1 line added fake timers to `xJet`.
:::

What changed in the `v1.0.x` line of `@remotex-labs/xjet`, newest first.
It is the first line, so there are no earlier releases.

## v1.0.1

- **Fixed**: [`xJet.mock`](mocks/mock) and [`xJet.spyOn`](mocks/spy) reach the exports of a module that esbuild wraps with `__toESM`,
  so a default or named import of a CommonJS package can be mocked.
- **Changed**: A mock is marked with `xJetMock` instead of `isMock`.

## v1.0.0

The first release: a test runner that bundles each spec with esbuild and runs it in a sandbox,
with Jest-style tests and matchers.

```bash
xjet --files "**/*.spec.ts" --reporter json
```

- **Added**: [`describe`](tests/describe), [`test` and `it`](tests/test) with `.skip`, `.only`, and `.todo`,
  the [lifecycle hooks](tests/hooks), and data-driven cases with [`.each`](tests/each).
- **Added**: [`expect`](xjet-expect/equality) from `@remotex-labs/xjet-expect`, with matchers for
  [numbers](xjet-expect/number), [strings](xjet-expect/string), [objects](xjet-expect/object), [functions](xjet-expect/functions),
  and [mocks](xjet-expect/mock), [asymmetric matchers](xjet-expect/asymmetric), and the [`not`, `resolves`, and `rejects`](xjet-expect/modifiers) modifiers.
- **Added**: [`xJet.fn`](mocks/fn), [`xJet.mock`](mocks/mock), and [`xJet.spyOn`](mocks/spy), with `clearAllMocks`, `resetAllMocks`, and `restoreAllMocks`.
- **Added**: The [log methods](log) `xJet.log`, `info`, `warn`, `error`, and `debug`, which the reporter shows with the test that wrote them.
- **Added**: The [command line](configuration/cli) and the [config file](configuration/file), typed by `xJetConfig`.
- **Added**: [External runners](configuration/external-runners) through `TestRunnerInterface`, which run the suites on another machine or engine.

## See also

- [Guide](guide)
- [Configuration File](configuration/file)
