# Spy

`xJet.spyOn(target, key)` replaces one property of an object in place with a mock. The property may be a method,
a getter, or a plain value, on an instance, a prototype, a class, or a global such as `console` or `process.stdout`.
By default the spy calls through to the original, so it observes without changing behavior until you tell it otherwise.

```ts
test('logs a warning', () => {
    const warn = xJet.spyOn(console, 'warn').mockImplementation(() => undefined);

    validate({});

    expect(warn).toHaveBeenCalledWith('missing name');
});
```

The spy is the same [mock function](fn#api) as `xJet.fn` returns, and `mockRestore()` puts the original property back.

## Methods

```ts
const api = {
    get(path: string) {
        return `original ${ path }`;
    }
};

test('stubs one call, then calls through', () => {
    const spy = xJet.spyOn(api, 'get');
    spy.mockReturnValueOnce('stubbed');

    expect(api.get('/a')).toBe('stubbed');
    expect(api.get('/b')).toBe('original /b');
    expect(spy).toHaveBeenCalledTimes(2);
});
```

Spy on a prototype to affect every instance:

```ts
xJet.spyOn(Renderer.prototype, 'render').mockReturnValue(undefined);
```

## Properties and static members

A spy on a value property is a getter mock: each read is a call, and the returned value is what the reader sees.

```ts
class Example {
    static mode = 'production';

    static double(x: number) {
        return x * 2;
    }
}

test('spies on static members', () => {
    xJet.spyOn(Example, 'mode').mockReturnValueOnce('test');
    xJet.spyOn(Example, 'double').mockImplementationOnce(x => x * 10);

    expect(Example.mode).toBe('test');
    expect(Example.double(3)).toBe(30);
});
```

## Spies on packages

Exports of packages loaded from `node_modules` at run time are made writable when the spec first requires them, so
spying on an imported module object works for external packages and Node.js built-ins alike.

```ts
import fs from 'fs';

test('pretends the file exists', () => {
    xJet.spyOn(fs, 'existsSync').mockReturnValue(true);
    expect(fs.existsSync('/missing')).toBe(true);
});
```

To replace a whole module for every test in the spec, use [`xJet.mock('id', factory)`](mock#mocking-a-module-by-id).

## Typing spies

`SpyOfType<T, K>` is the type that `xJet.spyOn(target, key)` returns, for declaring a spy variable.

```ts
import type { SpyOfType } from '@remotex-labs/xjet';
import fs from 'fs';

let exists: SpyOfType<typeof fs, 'existsSync'>;

beforeEach(() => {
    exists = xJet.spyOn(fs, 'existsSync');
});
```

## Cleaning up

Spies are tracked with every other mock. Restore them all after each test with `xJet.restoreAllMocks()` in an
`afterEach` hook, or with the [`restoreMocks`](../configuration/file#options) option.

```ts
afterEach(() => {
    xJet.restoreAllMocks();
});
```

| Task | How |
| --- | --- |
| Spy on a method | `xJet.spyOn(object, 'method')` |
| Spy on a property or getter | `xJet.spyOn(object, 'property')` |
| Spy on every instance | `xJet.spyOn(Class.prototype, 'method')` |
| Spy on a static member | `xJet.spyOn(Class, 'member')` |
| Silence a global | `xJet.spyOn(console, 'log').mockImplementation(() => undefined)` |

## See also

- [Function](fn)
- [Mock](mock)
- [Stubs](stubs)
- [Mock matchers](../xjet-expect/mock)
