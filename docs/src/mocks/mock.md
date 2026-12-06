# Mock

`xJet.mock` replaces something that other code already uses. It has two forms:

| Form | Replaces | Lifetime |
| --- | --- | --- |
| `xJet.mock(binding, implementation?)` | One imported function, class, or value, where every importer sees it. | Until `mockRestore()` or `xJet.restoreAllMocks()`. |
| `xJet.mock('module-id', factory)` | A whole module, by the id the spec imports it with. | The whole spec file. |

## Mocking a binding

Pass the imported value itself. The binding that importers read becomes a [mock function](fn), so the same name is
also the assertion target.

```ts
import { readFileSync } from 'fs';
import { collectFiles } from './glob';
import { build } from './build';

test('builds every collected file', () => {
    xJet.mock(collectFiles).mockReturnValue([ 'a.ts', 'b.ts' ]);
    xJet.mock(readFileSync).mockReturnValue('export {}');

    build('src');

    expect(collectFiles).toHaveBeenCalledWith('src');
    expect(readFileSync).toHaveBeenCalledTimes(2);
});
```

The optional second argument is the implementation:

```ts
function sayHello(name: string): string {
    return `Hello, ${ name }!`;
}

test('replaces and restores', () => {
    const mock = xJet.mock(sayHello, () => 'Hi!');
    expect(sayHello('Bob')).toBe('Hi!');

    mock.mockRestore();
    expect(sayHello('Bob')).toBe('Hello, Bob!');
});
```

### Classes

A class mock takes an implementation that returns the instance, which may be partial.

```ts
import { UserService } from './user.service';

test('uses a fake service', () => {
    xJet.mock(UserService, () => ({ find: xJet.fn(() => ({ name: 'Alice' })) }));

    expect(new UserService().find(1).name).toBe('Alice');
});
```

### Values

Objects and other values can be mocked the same way; the implementation returns the replacement value.

```ts
import { config } from './config';

test('overrides the config', () => {
    const mock = xJet.mock(config, () => ({ apiUrl: 'https://test.example.com', timeout: 10 }));
    expect(config.apiUrl).toBe('https://test.example.com');

    mock.mockRestore();
});
```

To replace one property of an object, such as `config.apiUrl`, use [`xJet.spyOn`](spy) instead.

### What a binding mock reaches

`xJet.mock(binding)` swaps the binding that importers see. It does not rewrite the function's definition, so a call
from inside the module that defines it still reaches the original. Use it to isolate a unit from collaborators in
other modules.

Packages loaded from `node_modules` at run time, through [`build.external`](../configuration/file#build-options) or
`packages: 'external'`, often define their exports as getters. xJet copies such a package's exports into a plain
object the first time the spec requires it, so its bindings can be mocked as well, and the code under test sees the mock.

## Mocking a module by id

`xJet.mock('id', factory)` replaces a module for the whole spec. The id is the module specifier exactly as the spec
writes it, such as `'./config'`, `'fs'`, or `'node:path'`. The factory receives the real module and returns the replacement.

```ts
import { readFileSync } from 'fs';
import { loadConfig } from './config';

xJet.mock('fs', actual => ({
    ...actual,
    readFileSync: xJet.fn(() => '{"port":8080}')
}));

test('reads the config file', () => {
    expect(loadConfig().port).toBe(8080);
    expect(readFileSync).toHaveBeenCalled();
});
```

| Behavior | Details |
| --- | --- |
| Scope | The id resolves from the spec's folder, and every import that resolves to the same module, from the spec or from the code under test, reads the replacement. |
| Module kinds | Works for bundled source files, external packages, and Node.js built-ins. |
| Timing | xJet finds `xJet.mock('id', ...)` calls when it builds the spec, so the id must be a string literal. A spec that mocks modules is bundled on its own. |
| Factory | Runs once, lazily, the first time an export is read, so it may use variables declared above it. |
| Missing exports | Exports the factory leaves out read as `undefined`; spread `actual` to keep them. |
| Real module | Still loads, since its export names shape the replacement. |

::: tip 🧪 Binding or module?
Mock a binding when one test needs a different result and the next test needs the real thing; it is restored with
`mockRestore()`. Mock a module by id when every test in the spec should see the replacement, such as a fake
filesystem or a clock.
:::

## API

The mock that `xJet.mock(binding)` returns has the full [mock function API](fn#api): `mock.calls`,
`mockReturnValue`, `mockImplementation`, `mockRestore`, and the rest.

## See also

- [Function](fn)
- [Spy](spy)
- [Stubs](stubs)
- [Mock matchers](../xjet-expect/mock)
