# Function

`xJet.fn()` creates a standalone mock function. It records every call and can return values, resolve or reject
promises, or run a replacement implementation. Every [mock matcher](../xjet-expect/mock) accepts it.

```ts
test('calls the callback with the result', () => {
    const callback = xJet.fn();
    compute(2, callback);

    expect(callback).toHaveBeenCalledWith(4);
});
```

```ts
xJet.fn(implementation?, restore?)
```

| Argument | Description |
| --- | --- |
| `implementation` | The function the mock runs when nothing else is queued. Without it, the mock returns `undefined`. |
| `restore` | Called by `mockRestore()`. When it returns a function, that function becomes the new implementation. |

`xJet.fn` creates a new function and leaves the original alone. To replace a function that other code already
calls, use [`xJet.mock`](mock) or [`xJet.spyOn`](spy).

## Controlling the result

```ts
test('queues results', async () => {
    const fetchUser = xJet.fn(async (id: number) => ({ id, name: 'real' }));

    fetchUser.mockResolvedValueOnce({ name: 'first' });   // deep-partial values are accepted
    fetchUser.mockRejectedValueOnce(new Error('offline'));

    await expect(fetchUser(1)).resolves.toEqual({ name: 'first' });
    await expect(fetchUser(1)).rejects.toThrow('offline');
    await expect(fetchUser(1)).resolves.toEqual({ id: 1, name: 'real' });
});
```

One-time values (`...Once`) are used first, in the order they were queued, then the default set with
`mockImplementation`, `mockReturnValue`, `mockResolvedValue`, or `mockRejectedValue`, then the original implementation.

## Mocking a constructor

A mock can be called with `new`. The implementation's return value becomes the instance, and each instance is
recorded in `mock.instances`.

```ts
class User {
    constructor(public name: string) {}
}

test('constructs a mocked user', () => {
    const UserMock = xJet.fn((name: string) => ({ name: `Mocked ${ name }` }));
    const user = new UserMock('Alice');

    expect(user.name).toBe('Mocked Alice');
    expect(UserMock.mock.instances).toHaveLength(1);
});
```

## Restoring

`mockRestore()` clears the recorded calls and puts the original implementation back. When a custom `restore` function
was given, it runs, and if it returns a function, that function becomes the implementation instead.

```ts
const double = xJet.fn((x: number) => x * 2, () => (x: number) => x * 4);

double.mockImplementation(x => x * 3);
double(5);              // 15
double.mockRestore();
double(5);              // 20, from the function that restore returned
```

## API

| Method or property | Description |
| --- | --- |
| `mock.calls` | The arguments of every call. |
| `mock.lastCall` | The arguments of the most recent call, or `undefined`. |
| `mock.results` | `{ type: 'return' \| 'throw', value }` for every call. |
| `mock.contexts` | The `this` value of every call. |
| `mock.instances` | The instances created with `new`. |
| `mock.invocationCallOrder` | A global sequence number per call, to compare the call order of different mocks. |
| `original` | The original implementation. |
| `_isMockFunction` | Always `true`; lets tools detect a mock. |
| `getMockName()` / `mockName(name)` | Read or set the name shown in matcher messages. |
| `mockClear()` | Clear the recorded calls; keep the implementation. |
| `mockReset()` | Clear the calls and remove every implementation, so the mock returns `undefined`, as in Jest. |
| `mockRestore()` | Reset, then put the original implementation back. |
| `getMockImplementation()` | The current default implementation, or `undefined`. |
| `getNextImplementation()` | The implementation the next call will use. |
| `mockImplementation(fn)` / `mockImplementationOnce(fn)` | Replace the implementation, always or for the next call. |
| `mockReturnValue(value)` / `mockReturnValueOnce(value)` | Return a value. |
| `mockResolvedValue(value)` / `mockResolvedValueOnce(value)` | Return a resolved promise. |
| `mockRejectedValue(reason)` / `mockRejectedValueOnce(reason)` | Return a rejected promise; the reason may be any value. |

## Typing mocks

Three helper types are exported from `@remotex-labs/xjet`.

| Type | Use |
| --- | --- |
| `MockOfType<typeof fn>` | The type that `xJet.fn(fn)` and `xJet.mock(fn)` return, so a mock variable needs no cast. Calling it returns a partial of the real result. |
| `SpyOfType<T, K>` | The type that `xJet.spyOn(target, key)` returns. |
| `DeepPartialType<T>` | The partial shape that `mockReturnValue` and `mockResolvedValue` accept. |

```ts
import type { MockOfType } from '@remotex-labs/xjet';
import { readFile } from 'fs/promises';

let read: MockOfType<typeof readFile>;

beforeEach(() => {
    read = xJet.mock(readFile);
    read.mockResolvedValue('text');
});
```

## Cleaning up every mock

Every mock created with `xJet.fn`, `xJet.mock`, or `xJet.spyOn` is tracked, so one call cleans them all.

| Function | Effect | Option that runs it before each test |
| --- | --- | --- |
| `xJet.clearAllMocks()` | `mockClear()` on every mock. | `clearMocks` / `--clearMocks` |
| `xJet.resetAllMocks()` | `mockReset()` on every mock. | `resetMocks` / `--resetMocks` |
| `xJet.restoreAllMocks()` | `mockRestore()` on every mock, then undoes every [stub](stubs). | `restoreMocks` / `--restoreMocks` |

When more than one option is on, `restoreMocks` wins over `resetMocks`, and `resetMocks` over `clearMocks`.

## See also

- [Mock](mock)
- [Spy](spy)
- [Stubs](stubs)
- [Mock matchers](../xjet-expect/mock)
