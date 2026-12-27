# Snapshot Matchers

A snapshot stores a value the first time a test runs, and later runs compare against it. xJet adds two snapshot
matchers to `expect`: one keeps the snapshots in a file next to the spec, the other writes them into the test itself.

```ts
test('renders the summary', () => {
    expect(summary({ passed: 3, failed: 1 })).toMatchSnapshot();
});

test('parses an addition', () => {
    expect(parse('1 + 2')).toMatchInlineSnapshot(`
        Object {
          op: "+",
          left: 1,
          right: 2
        }
    `);
});
```

A snapshot is the value as xjet-expect serializes it, the same text that its diffs show.

| Situation | Result |
| --- | --- |
| No snapshot yet | It is written, and the test passes. |
| The value matches | The test passes. |
| The value differs | The test fails with a diff, unless [`-u`](../configuration/cli#options) asks to rewrite the snapshot. |

## `toMatchSnapshot(hint?)`

The snapshots of a spec live in `__snapshots__/<spec>.snap` next to it, a JSON file with sorted keys, so its diffs
stay small in review. Commit it with the spec.

```json
{
    "math > adds 1": "3",
    "math > adds: label 1": "\"second\""
}
```

The key is the full name of the test, its describes and its own name joined with ` > `, then the counter of the
snapshot in that test. A `hint` names a snapshot, and becomes part of its key after a colon:

```ts
describe('math', () => {
    test('adds', () => {
        expect(1 + 2).toMatchSnapshot();          // 'math > adds 1'
        expect('second').toMatchSnapshot('label'); // 'math > adds: label 1'
    });
});
```

::: warning 🧹 Obsolete snapshots
A snapshot whose test was renamed or removed stays in the file. Delete the file and run again to rebuild it.
:::

## `toMatchInlineSnapshot(snapshot?)`

Called without an argument, the matcher writes the snapshot into the call, through the source map, so it lands in
the TypeScript file. A value of one line stays on the line of the call, and a longer one is indented under it.

```ts
expect('one line').toMatchInlineSnapshot();
// after the first run:
expect('one line').toMatchInlineSnapshot(`"one line"`);
```

The comparison ignores the indentation of the snapshot, so reformatting the file keeps it passing.
Backticks, backslashes, and `${` in the value are escaped in the written literal.

## Updating snapshots

Run with `-u` (`--updateSnapshot`) to rewrite every snapshot that does not match, in files and inline alike.
The summary names what was written:

```bash
xjet -u
```

```text
Snapshots:   1 written, 1 updated
```

`updated` counts snapshot file entries that existed before. `written` counts new entries and inline snapshots.

### Obsolete snapshots

A snapshot that no test checked is obsolete, such as the snapshot of a renamed or deleted test.
The summary counts them, and `-u` removes them from the snapshot file, which is deleted once it holds no snapshot:

```text
Snapshots:   1 written, 1 obsolete (remove with -u)
```

A snapshot only counts as obsolete when its test could have checked it.
The snapshots of a test that failed, was skipped, or was left out by [`--filter`](../configuration/cli#selecting-tests) stay as they are,
and a suite that ended with an error reports none, so a partial run never deletes a valid snapshot.
Inline snapshots live in the test itself, so they are never obsolete.

::: info ✅ Assertions and modifiers
Each snapshot comparison counts toward [`expect.assertions(n)`](../tests/test#counting-assertions).
The snapshot matchers do not take `.not`, `.resolves`, or `.rejects`, as in Jest: await the value first.
:::

## Remote runners

Snapshots work on [remote runners](../configuration/runners) too: the suite sends the snapshots it wrote back with its
events, along with the keys of its [obsolete snapshots](#obsolete-snapshots), and the main process writes and cleans every file,
so the remote environment needs no access to the project.

## See also

- [Equality](equality)
- [Modifiers](modifiers)
- [CLI Options](../configuration/cli)
