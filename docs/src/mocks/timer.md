# Timer

Fake timers replace `setTimeout`, `setInterval`, `clearTimeout`, `clearInterval`, and `Date.now` with a virtual clock
that only moves when the test moves it. Time-dependent code then runs instantly and deterministically.

```ts
beforeEach(() => {
    xJet.useFakeTimers();
});

afterEach(() => {
    xJet.useRealTimers();
});

test('calls back after one second', () => {
    const callback = xJet.fn();
    setTimeout(callback, 1000);

    expect(callback).not.toHaveBeenCalled();
    xJet.advanceTimersByTime(1000);
    expect(callback).toHaveBeenCalledTimes(1);
});
```

Test and hook timeouts always run on the real timers, so fake timers can neither stop nor stretch them.

## API

| Function | Description |
| --- | --- |
| `xJet.useFakeTimers()` | Install the virtual clock, starting at the current time. `Date.now()` returns the virtual time. |
| `xJet.useRealTimers()` | Put the real timers back and drop every pending fake timer. |
| `xJet.clearAllTimers()` | Drop every pending fake timer without running it. |
| `xJet.advanceTimersByTime(ms)` | Move the clock forward and run every timer that falls due, including timers those callbacks schedule within the window. |
| `xJet.runAllTimers()` | Run timers until none is left. Throws after 100,000 timers, which signals an endless interval. |
| `xJet.runOnlyPendingTimers()` | Run only the timers pending at the time of the call; timers they schedule wait. |
| `xJet.advanceTimersByTimeAsync(ms)` | Like `advanceTimersByTime`, but lets promises settle between timers. |
| `xJet.runAllTimersAsync()` | Like `runAllTimers`, but lets promises settle between timers. |
| `xJet.runOnlyPendingTimersAsync()` | Like `runOnlyPendingTimers`, but lets promises settle between timers. |
| `xJet.flushPromises()` | Wait until every queued promise callback has run. |
| `xJet.waitFor(check, options?)` | Retry `check` until it passes, then return its value. |
| `xJet.sleep(ms?)` | Wait on the real timers, even while fake timers are installed. `0` waits one turn of the event loop. |

Timers due at the same time run in the order they were scheduled. An interval is rescheduled before its callback runs,
so the callback may clear it.

## Intervals

```ts
test('ticks five times', () => {
    xJet.useFakeTimers();
    const tick = xJet.fn();
    setInterval(tick, 100);

    xJet.advanceTimersByTime(500);
    expect(tick).toHaveBeenCalledTimes(5);
});
```

## Timer handles

The fake `setTimeout` and `setInterval` return a handle with the methods of Node's `Timeout`, so code that calls
`.unref()` or `.refresh()` runs unchanged:

| Method | Description |
| --- | --- |
| `refresh()` | Restart the full delay from the current virtual time. A timer that already fired runs again, a cleared one does not. |
| `unref()`, `ref()`, `hasRef()` | Set and read the flag. An unreferenced fake timer still fires. |
| `close()` | Clear the timer, as `clearTimeout` does. |

```ts
test('holds the save until the typing stops', () => {
    xJet.useFakeTimers();
    const save = xJet.fn();
    const timer = setTimeout(save, 100);

    xJet.advanceTimersByTime(80);
    timer.refresh();
    xJet.advanceTimersByTime(80);
    expect(save).not.toHaveBeenCalled();

    xJet.advanceTimersByTime(20);
    expect(save).toHaveBeenCalledTimes(1);
});
```

The handle converts to a numeric id, and `clearTimeout` and `clearInterval` accept either one.

## Pending timers only

```ts
test('runs one round of retries', () => {
    xJet.useFakeTimers();
    const log: Array<string> = [];
    setTimeout(() => {
        log.push('first');
        setTimeout(() => log.push('retry'), 100);
    }, 100);

    xJet.runOnlyPendingTimers();
    expect(log).toEqual([ 'first' ]);

    xJet.runOnlyPendingTimers();
    expect(log).toEqual([ 'first', 'retry' ]);
});
```

## Async helpers

When a timer callback starts async work whose own timers must also run, use the async variants. They wait for
pending promises between timers.

```ts
test('polls until ready', async () => {
    xJet.useFakeTimers();
    const poll = startPolling(); // awaits fetch(), then schedules the next poll with setTimeout

    await xJet.advanceTimersByTimeAsync(3000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    poll.stop();
});
```

`xJet.flushPromises()` waits for the real `setImmediate`, so every promise callback queued so far runs, even while fake
timers are installed.

```ts
test('updates after the promise settles', async () => {
    store.load();            // kicks off a promise chain
    await xJet.flushPromises();
    expect(store.ready).toBe(true);
});
```

`xJet.waitFor(check, { timeout, interval })` calls `check` until it stops throwing and returns anything but `false` or `null`, and
returns that value. It retries every `interval` milliseconds (20 by default) for up to `timeout` milliseconds
(1000 by default), then throws the last error of the check, or a timeout error. The retries use the real timers.

```ts
test('the server comes up', async () => {
    server.start();
    const port = await xJet.waitFor(() => server.port, { timeout: 2000 });
    expect(port).toBeGreaterThan(0);
});
```

## See also

- [Function](fn)
- [Stubs](stubs)
- [Tests: timeouts](../tests/test#timeouts)
