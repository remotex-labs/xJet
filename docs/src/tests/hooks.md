# Hooks

Hooks run setup and teardown code around the tests of a describe, or of the whole spec when declared at the top level.

| Hook | Runs |
| --- | --- |
| `beforeAll(fn, timeout?)` | Once, before the first test of its describe. |
| `afterAll(fn, timeout?)` | Once, after the last test of its describe. |
| `beforeEach(fn, timeout?)` | Before every test inside its describe, nested ones included. |
| `afterEach(fn, timeout?)` | After every test inside its describe, nested ones included. |

A hook body may be synchronous, return a promise, or take a `done` callback, exactly like a [test body](test#async-tests).
The optional `timeout` is in milliseconds and defaults to the configured [`timeout`](../configuration/file#options).

```ts
beforeAll(async () => {
    await db.connect();
});

afterEach(() => {
    xJet.restoreAllMocks();
});

beforeEach(done => {
    cache.clear(done);
}, 1000);
```

## Order

`beforeEach` hooks run from the outermost describe in, and `afterEach` hooks from the innermost describe out.
`beforeAll` and `afterAll` run around the describe they belong to.

```ts
beforeEach(() => console.log('root beforeEach'));

describe('A', () => {
    beforeAll(() => console.log('A beforeAll'));
    beforeEach(() => console.log('A beforeEach'));
    afterEach(() => console.log('A afterEach'));

    describe('B', () => {
        beforeEach(() => console.log('B beforeEach'));
        afterEach(() => console.log('B afterEach'));
        test('my test', () => console.log('test'));
    });
});
```

```text
A beforeAll
root beforeEach
A beforeEach
B beforeEach
test
B afterEach
A afterEach
```

## Errors in hooks

| Hook fails | Result |
| --- | --- |
| `beforeEach` | The test fails. The remaining `beforeEach` hooks and the test body are skipped; the `afterEach` hooks still run. |
| `afterEach` | The test fails. Every other `afterEach` hook still runs. |
| `beforeAll` | Every test in its describe fails with the hook's error, without running. |
| `afterAll` | The tests keep their results, and the error is reported as a suite error, which fails the suite. |

## See also

- [Tests](test)
- [Describe](describe)
- [Mocks cleanup options](../configuration/cli#options)
