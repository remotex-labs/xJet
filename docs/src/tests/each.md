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
| One array of rows | `test.each([ [ 1, 2 ], [ 3, 4 ] ])` | A row that is an array, spread into arguments: `(1, 2)` |
| One array of values | `test.each([ 'a', 'b' ])` | A row that is not an array, as the only argument: `('a')` |
| One argument per case | `test.each({ a: 1 }, { a: 2 })` | The case as the only argument: `({ a: 1 })`. A case that is an array stays whole: `test.each([ 1, 2 ], [ 3 ])` gives `([ 1, 2 ])`. |
| Tagged template table | ``test.each`a \| b ${ 1 } \| ${ 2 }` `` | One object per row keyed by the headings: `({ a: 1, b: 2 })` |

A single case is enough, so `test.each([ 'only' ])` registers one test. An empty table throws.

```ts
test.each(
    { input: '', expected: [] },
    { input: 'a,b', expected: [ 'a', 'b' ] }
)('splits "$input"', ({ input, expected }) => {
    expect(split(input)).toEqual(expected);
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

A table whose values do not fill the last row throws, and so does an empty heading.

## Name formatting

| Placeholder | Inserts | Example name | Result |
| --- | --- | --- | --- |
| `%s` | The value as a string | `'value: %s'` | `value: foo` |
| `%d`, `%f` | The value as a number | `'ratio: %d'` | `ratio: 3.14` |
| `%i` | The value as a number without its fraction | `'id: %i'` | `id: 42` |
| `%j` | The value as JSON | `'json: %j'` | `json: {"a":1}` |
| `%o`, `%p` | The value serialized on one line | `'value: %p'` | `value: [ 1, 2, 3 ]` |
| `%#` | The index of the case | `'case %#'` | `case 0` |
| `%%` | A literal percent sign | `'100%%'` | `100%` |
| `$name` | A property of the case object | `'Hi, $name'` | `Hi, Jane` |
| `$name.path` | A nested property | `'$user.id'` | `42` |
| `$#` | The index of the case | `'row $#'` | `row 0` |

Each `%` placeholder consumes the next argument of the case, in order.

::: info 🏷️ `$` placeholders
`$name` placeholders read from the first argument of the case, such as a template table row or an object case.
A key that the case does not have stays in the name as written, and a value that is not a string is serialized,
so `$user` of `{ user: { id: 1 } }` becomes `Object { id: 1 }`.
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
