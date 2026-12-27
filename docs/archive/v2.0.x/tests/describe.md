# Describe

`describe` groups tests under a shared name and shared [hooks](hooks). Describes nest, and the names of every level
form the full name of a test, such as `users > admins > can delete`.

```ts
describe('Calculator', () => {
    test('adds numbers', () => {
        expect(2 + 2).toBe(4);
    });
});
```

A describe body runs once, when the spec loads, to collect the tests and hooks inside it. It must be synchronous:
a body that returns a promise throws. Put async setup in a [`beforeAll`](hooks) hook instead.

A describe without any test inside it, at any depth, prints the warning `The describe "Calculator" declares no test.` at its line,
since an empty body is usually a forgotten one. A spec file without any test, counting the tests inside its describes, fails
with `The suite does not declare any test.` A `test.todo` or a skipped test counts as a test.

## Modifiers

| Modifier | Effect |
| --- | --- |
| `describe.skip` | Every test inside is reported as skipped. |
| `describe.only` | The describe runs alone: tests outside every `.only` describe or test in the spec are skipped. |
| `describe.each` | Registers one describe per case. See [Each](each). |

Modifiers chain like the [test modifiers](test#modifiers), so `describe.only.each(...)` works, and a contradicting
chain such as `describe.skip.only` throws.

## How `.only` works

When a spec contains any `.only`, only the marked describes and tests run. A `describe.only` includes every test and
nested describe inside it. Several `.only` marks in one spec all run.

```ts
describe('users', () => {
    describe.only('admins', () => {
        test('admin-only feature', () => {});
    });

    describe('guests', () => {
        test('guest-only feature', () => {});
    });
});

describe.only('products', () => {
    test('product listing', () => {});
});
```

Here `admins` and `products` run, and `guests` is skipped. `.only` never affects other spec files.

## `describe.each`

`describe.each` takes the same tables as [`test.each`](each) and formats the describe name with the same placeholders.

```ts
describe.each([
    [ 'json', JSON.parse ],
    [ 'yaml', parseYaml ]
])('%s parser', (name, parse) => {
    test('reads an empty document', () => {
        expect(parse('{}')).toEqual({});
    });
});
```

## See also

- [Tests](test)
- [Hooks](hooks)
- [Each](each)
- [CLI selection with `--filter` and `--exact`](../configuration/cli#selecting-tests)
