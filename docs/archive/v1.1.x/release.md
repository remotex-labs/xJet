# Release Notes

::: warning 🗄️ Archived version
These are the notes for an archived version. See the [current release notes](/release) for the supported line.
The 1.2 to 1.5 line added async timer control, `require` interception for `xJet.mock`, and runner improvements.
:::

What changed in the `v1.1.x` line of `@remotex-labs/xjet`, newest first.
For the lines before it see [Earlier releases](#earlier-releases).

## v1.1.1

- **Fixed**: The console reporter keeps the console output that came before the run, instead of clearing it when it starts.

## v1.1.0

Fake timers, so a test controls time instead of waiting for it.

```ts
xJet.useFakeTimers();
setTimeout(callback, 1000);
xJet.advanceTimersByTime(1000);
expect(callback).toHaveBeenCalled();
```

- **Added**: [`xJet.useFakeTimers` and `xJet.useRealTimers`](mocks/timer) replace and restore `setTimeout` and `setInterval`.
- **Added**: [`xJet.advanceTimersByTime`, `xJet.runAllTimers`, and `xJet.runOnlyPendingTimers`](mocks/timer#timer-api) move the fake clock and run the timers that fall due.
- **Changed**: The docs moved to `@viteplus/versions`, so each line keeps its own pages.

## Earlier releases

- [v1.0.x](/v1.0.x/release) - the 1.0 line (archived docs).

## See also

- [Guide](guide)
- [Timer](mocks/timer)
