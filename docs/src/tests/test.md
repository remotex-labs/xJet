# Tests

`test` registers one test case. `it` is the same function under another name.

```ts
test('adds numbers', () => {
    expect(1 + 2).toBe(3);
});
```

```ts
test(name: string, fn?: () => unknown, timeout?: number): void
```

| Argument | Description |
| --- | --- |
| `name` | The test name. Together with its describes it forms the full name, such as `math > adds numbers`. |
| `fn` | The body. A test without a body is a todo. |
| `timeout` | The timeout in milliseconds; the configured [`timeout`](../configuration/file#options) (5000) when omitted. |

A test fails when its body throws, returns a rejected promise, fails an assertion, calls `done` with an error, or
runs past its timeout. An uncaught exception or unhandled rejection while the test runs also fails it.
Declaring a test, describe, or hook inside a running test throws, since every declaration happens while the spec loads.

## Modifiers

| Modifier | Effect |
| --- | --- |
| `test.skip` | Reported as skipped; the body never runs. |
| `test.only` | Runs alone: when any test or describe in the spec is `.only`, every other test in that spec is skipped. |
| `test.todo` | Reported as todo; a body, if given, never runs. |
| `test.failing` | Expected to fail: the test passes when the body fails, and fails when the body passes. |
| `test.each` | Registers one test per case. See [Each](each). |

Modifiers chain, so `test.only.each(...)` and `test.failing.each(...)` work. A chain that contradicts itself, such as
`test.skip.only`, `test.todo.failing`, or `test.skip.failing`, throws when the spec loads.

```ts
test.skip('temporarily disabled', () => {
    // never runs
});

test.only('runs alone', () => {
    expect(true).toBe(true);
});

test.todo('handles unicode input');

test.failing('known bug #42', () => {
    expect(parse('')).toEqual([]); // fails today, so the test passes
});
```

`.only` applies per spec file: other spec files in the run are not affected.

## Async tests

A body that returns a promise is awaited.

```ts
test('loads the user', async () => {
    const user = await loadUser(1);
    expect(user.name).toBe('Alice');
});
```

A body that declares one more parameter than its `.each` case provides receives a `done` callback, and the test
finishes when `done()` is called. `done(error)` fails the test.

```ts
test('emits ready', done => {
    server.once('ready', () => done());
    server.start();
});

test.each([ 1, 2 ])('emits %d', (value, done) => {
    emitter.once('value', received => {
        expect(received).toBe(value);
        done();
    });
    emitter.emit('value', value);
});
```

## Timeouts

The third argument overrides the default timeout for one test. The timeout runs on the real timers, so
[fake timers](../mocks/timer) cannot stop or extend it.
[`--debug`](../configuration/cli#debugging) turns the timeouts of tests and hooks off, so a test can stay paused at a breakpoint.

```ts
test('slow import', async () => {
    await importLargeFile();
}, 20_000);
```

### Work left running after a test

The default timeout also bounds the wait after the last test of a file: the suite waits while the timers it started
are pending, so a timer that throws after its test ended still fails the suite.

```ts
test('leaves a timer behind', () => {
    setTimeout(() => {
        throw new Error('late'); // fails the suite, mapped to this line
    }, 50);
});
```

A timer that is still pending at the end, such as an interval nobody cleared, makes the suite wait the full timeout,
then logs the warning `The suite left 1 timer running after its last test.` without failing it.

## Failing a test on purpose

The global `fail(error?)` throws, failing the running test, as in Jest:

| Call | The test fails with |
| --- | --- |
| `fail()` | `fail() was called.` |
| `fail('message')` | The message, as a `FailError` |
| `fail(error)` | That error itself, with its type, message, and stack |
| `fail(value)` | Any other value, formatted as `console.log` prints it, as a `FailError` |

```ts
test('rejects a bad token', async () => {
    try {
        await verify('bad');
        fail('verify() should have thrown');
    } catch (error) {
        expect(error).toBeInstanceOf(TokenError);
    }
});
```

Passing a caught error keeps its stack, so the failure points at the code that threw:

```ts
test('loads the config', async () => {
    const result = await load().catch((error: unknown) => fail(error));
    expect(result.port).toBe(80);
});
```

## Counting assertions

`expect.assertions(n)` fails the test unless exactly `n` assertions ran, and `expect.hasAssertions()` fails it
unless at least one ran. They catch callbacks that never fire.

```ts
test('calls back twice', () => {
    expect.assertions(2);
    forEachItem([ 1, 2 ], value => expect(value).toBeGreaterThan(0));
});
```

## See also

- [Describe](describe)
- [Hooks](hooks)
- [Each](each)
- [Equality matchers](../xjet-expect/equality)
