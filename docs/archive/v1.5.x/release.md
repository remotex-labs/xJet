# Release Notes

::: warning 🗄️ Archived version
These are the notes for an archived version. See the [current release notes](/release) for the supported line.
The 2.0 line rebuilt the runner on worker threads and added coverage, module mocks by id, and global and environment stubs.
:::

What changed in the `v1.2.x` to `v1.5.x` line of `@remotex-labs/xjet`, newest first.
For the lines before it see [Earlier releases](#earlier-releases).

## v1.5.6

- **Changed**: The JUnit reporter emits one root `testsuites` element, with a `package` attribute on each suite that names the runner it ran on.

## v1.5.5

- **Fixed**: `BigInt` values in test results and logs no longer break the reporters; packets and reports are encoded with a JSON variant that keeps them.
- **Fixed**: Mock implementations are invoked with `Reflect.apply`, so a mock still works when `Function.prototype.apply` or `call` is itself mocked.
- **Fixed**: A runtime error raised inside the sandbox keeps its original error as the cause.
- **Changed**: The `preserveSymlinks` build option is no longer set by xJet.

## v1.5.3 and v1.5.4

- **Fixed**: Arguments of [`test.each`](tests/each) cases are passed to the test body unchanged, so a row that is itself an array is no longer unpacked by mistake.

## v1.5.1 and v1.5.2

- **Changed**: `@remotex-labs/xmap` is updated to `4.0.5` for source map lookups.
- **Fixed**: The transpiled suites carry a `//# sourceURL` comment again, so stack traces name the spec file.

## v1.5.0

- **Changed**: The `dispatch` method of an [external runner](configuration/external-runners) receives a third argument, the spec path relative to the project root.
- **Changed**: `__dirname` and `__filename` are defined on `globalThis` inside external targets.
- **Changed**: The repository moved to pnpm, and the docs deploy on each GitHub release.

## v1.4.0

- **Added**: The local runner exposes `globalThis` inside the sandbox, so specs can read and stub globals through it.

## v1.3.1 to v1.3.6

- **Fixed**: `xJet.spyOn` reads the own property descriptor of the target and handles getters, setters, and methods on prototypes correctly.
- **Fixed**: Mocked functions keep the `this` value of each call.
- **Fixed**: A mock that throws still records the call arguments and a `throw` result.
- **Fixed**: `import.meta` inside external targets includes `dirname` and `filename`.

## v1.3.0

- **Added**: [`xJet.clearAllTimers()`](mocks/timer) removes every pending fake timer.
- **Added**: Async timer control, `advanceTimersByTimeAsync`, `runAllTimersAsync`, and `runOnlyPendingTimersAsync`, which let promises settle between timers.
- **Added**: `__dirname`, `__filename`, and `import.meta` are available inside specs and external targets.
- **Changed**: Object traversal uses `Reflect.ownKeys`, so symbol keys can be found and mocked.
- **Changed**: The mock value types handle promise return values, so `mockResolvedValue` takes the awaited type.

## v1.2.1 to v1.2.3

- **Added**: A `require` interception layer that lets [`xJet.mock`](mocks/mock) reach modules loaded with `require`.
- **Added**: `mockResolvedValue` and `mockReturnValue` accept partial values of the declared type.
- **Changed**: The mock registry holds weak references, so finished mocks are garbage collected.
- **Changed**: `@remotex-labs/xjet-expect` is updated to `2.1.2`.
- **Fixed**: Mocks are restored when a suite fails with an error.
- **Fixed**: The published bundle no longer includes the same package twice.

## Earlier releases

- [v1.1.x](/v1.1.x/release) - the 1.1 line (archived docs).
- [v1.0.x](/v1.0.x/release) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [Mock](mocks/mock)
- [Timer](mocks/timer)
