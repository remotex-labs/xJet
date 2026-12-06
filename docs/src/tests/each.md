# Each

`test.each` and `describe.each` register one test or describe per case of a table. The name is formatted per case,
and the case values are passed to the body.

```ts
test.each([
    [ 1, 1, 2 ],
    [ 2, 3, 5 ]
])('%d + %d = %d', (a, b, sum) => {
    expect(a + b).toBe(sum);
});
```

The returned function takes the name, the body, and an optional timeout, like [`test`](test). Every modifier works
in front of it: `test.only.each`, `test.skip.each`, `test.failing.each`, `describe.only.each`.

## Case forms

| Form | Example | The body receives |
| --- | --- | --- |
| One array, rows that are arrays | `test.each([ [ 1, 2 ], [ 3, 4 ] ])` | The row spread into arguments: `(1, 2)` |
| One array, rows that are not arrays | `test.each([ 'a', 'b' ])` | The row as the only argument: `('a')` |
| Several arguments | `test.each({ a: 1 }, { a: 2 })` | Each argument whole: `({ a: 1 })` |
| Tagged template table | ``test.each`a \| b ${ 1 } \| ${ 2 }` `` | One object per row keyed by the headings: `({ a: 1, b: 2 })` |

Several arguments are useful when each case is itself an array that must stay whole:

```ts
test.each([ 1, 2 ], [ 3, 4 ])('sums %j', pair => {
    expect(pair).toHaveLength(2);
});
```

### Tagged template tables

The first row holds the column headings separated by `|`, and every following row holds one `${ value }` per column.

```ts
test.each`
    a       | b       | sum
    ${ 1 }  | ${ 2 }  | ${ 3 }
    ${ 2 }  | ${ 5 }  | ${ 7 }
`('adds $a + $b = $sum', ({ a, b, sum }) => {
    expect(a + b).toBe(sum);
});
```

A table whose values do not fill the last row throws.

## Name formatting

| Placeholder | Inserts | Example name | Result |
| --- | --- | --- | --- |
| `%s` | The value as a string | `'value: %s'` | `value: foo` |
| `%d`, `%i` | The value as an integer | `'id: %d'` | `id: 42` |
| `%f` | The value as a float | `'ratio: %f'` | `ratio: 3.14` |
| `%j` | The value as JSON | `'json: %j'` | `json: {"a":1}` |
| `%o` | The value as an object | `'object: %o'` | `object: {}` |
| `%p` | The value pretty-printed | `'value: %p'` | `value: [1, 2, 3]` |
| `%#` | The index of the case | `'case %#'` | `case 0` |
| `%%` | A literal percent sign | `'100%%'` | `100%` |
| `$name` | A property of the case object | `'Hi, $name'` | `Hi, Jane` |
| `$name.path` | A nested property | `'$user.id'` | `42` |
| `$#` | The index of the case | `'row $#'` | `row 0` |

Each `%` placeholder consumes the next argument of the case, in order.

::: info 🏷️ `$` placeholders
`$name` placeholders read from an object case, such as a template table row. They are not applied when the name
also contains `%%`.
:::

## The `done` callback

A test body that declares one parameter more than its case provides receives a `done` callback after the case values,
as described in [Async tests](test#async-tests).

```ts
test.each([ [ 1 ], [ 2 ] ])('emits %d', (value, done) => {
    setImmediate(() => {
        expect(value).toBeGreaterThan(0);
        done();
    });
});
```

## See also

- [Tests](test)
- [Describe](describe)
- [Selecting tests by exact name](../configuration/cli#selecting-tests)
