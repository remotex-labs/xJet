# Stubs

Stubs set a global value or an environment variable for the length of a test and put the original back afterwards.
Unlike [mocks](fn), a stub records nothing; it only swaps a value.

```ts
afterEach(() => {
    xJet.unstubAll();
});

test('honors NO_COLOR', () => {
    xJet.stubEnv('NO_COLOR', '1');
    expect(paint('ok')).toBe('ok');
});

test('uses the injected fetch', async () => {
    xJet.stubGlobal('fetch', xJet.fn(async () => new Response('{}')));
    await expect(loadSettings()).resolves.toEqual({});
});
```

::: warning ⚠️ Assigning a global directly
A spec shares the real `globalThis` of its worker, so `globalThis.fetch = fake` or `process.env.X = '1'` stays set
for every later test in the file. `stubGlobal` and `stubEnv` record the original, and `unstubAll` or
`restoreAllMocks` puts it back. See [How a run works](../guide#how-a-run-works).
:::

## API

| Function | Description |
| --- | --- |
| `xJet.stubGlobal(name, value)` | Defines `globalThis[name]` as `value` and returns `value`. |
| `xJet.stubEnv(key, value)` | Sets `process.env[key]`; `undefined` removes the variable. |
| `xJet.unstubAll()` | Undoes every stub, newest first. |

On restore, a global gets its original property descriptor back, and a global that did not exist is deleted.
An environment variable gets its previous value back, and one that did not exist is removed.

## Restoring with the mocks

`xJet.restoreAllMocks()` also calls `xJet.unstubAll()`, and so does the [`restoreMocks`](../configuration/file#options)
option before every test. One cleanup call covers mocks, spies, and stubs.

```ts
afterEach(() => {
    xJet.restoreAllMocks(); // restores mocks and spies, then undoes the stubs
});
```

::: info 🧵 Isolation
Each spec file runs in its own worker thread, so a stub never leaks into another spec. Within one spec, undo stubs
between tests so that test order does not matter, especially with [`--randomize`](../configuration/cli#randomized-order).
:::

## See also

- [Function](fn)
- [Spy](spy)
- [Timer](timer)
