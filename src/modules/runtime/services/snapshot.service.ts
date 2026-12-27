/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { InlineSnapshotInterface, SnapshotEntryInterface } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { diffComponent, expect, serialize } from '@remotex-labs/xjet-expect';

/**
 * Compares values with the snapshots of one suite, and collects the snapshots that it writes.
 *
 * @remarks
 * A snapshot is the value as xjet-expect serializes it, the same text that its diffs show.
 * `toMatchSnapshot` keys each snapshot by the full name of the test and a counter, as Jest does,
 * and compares it with the entry of the snapshot file.
 * `toMatchInlineSnapshot` compares it with the text written in the call, without its indentation.
 * A snapshot that is missing is written, and one that does not match fails the test, unless `-u` asks to rewrite it.
 * The suite sends what was written in its `snapshot` event, and the main process writes the files.
 *
 * @example
 * ```ts
 * const snapshots = new SnapshotService({ 'math > adds 1': '3' }, false);
 * snapshots.match('math > adds', 1 + 2); // passes, the snapshot 'math > adds 1' holds '3'
 * snapshots.match('math > adds', 4);     // the snapshot 'math > adds 2' is new, so it is written
 * ```
 *
 * @since 2.0.0
 */

export class SnapshotService {
    /**
     * The snapshots that the suite wrote or rewrote in the snapshot file.
     *
     * @since 2.0.0
     */

    readonly entries: Array<SnapshotEntryInterface> = [];

    /**
     * The inline snapshots that the suite wrote or rewrote.
     *
     * @since 2.0.0
     */

    readonly inline: Array<InlineSnapshotInterface> = [];

    /**
     * The keys of the snapshot file that a test checked, whether they matched or not.
     *
     * @since 2.0.0
     */

    private readonly checked = new Set<string>();

    /**
     * How many snapshots each test took so far, by its name and hint.
     *
     * @since 2.0.0
     */

    private readonly counts = new Map<string, number>();

    /**
     * Creates the snapshots of one suite.
     *
     * @param stored - The snapshots of the snapshot file, by key
     * @param update - Whether a snapshot that does not match is rewritten instead of failing
     *
     * @since 2.0.0
     */

    constructor(private readonly stored: Record<string, string> = {}, private readonly update: boolean = false) {}

    /**
     * Compares a value with the next snapshot of a test in the snapshot file.
     *
     * @param name - The full name of the running test
     * @param received - The value
     * @param hint - A name that the test gives the snapshot, which becomes part of its key
     *
     * @throws Error - A `SnapshotError` with the diff, when the value does not match and `update` is off
     *
     * @remarks
     * The key is the name, the hint after a colon, and the number of the snapshot in the test,
     * so the snapshots of one test stay apart and in order.
     *
     * @example
     * ```ts
     * snapshots.match('parser > reads', ast, 'tree'); // the snapshot 'parser > reads: tree 1'
     * ```
     *
     * @since 2.0.0
     */

    match(name: string, received: unknown, hint?: string): void {
        const base = hint ? `${ name }: ${ hint }` : name;
        const count = (this.counts.get(base) ?? 0) + 1;
        this.counts.set(base, count);

        const key = `${ base } ${ count }`;
        this.checked.add(key);
        const value = serialize(received).join('\n');
        if (this.rewrite(this.stored[key], value, `Snapshot "${ key }" does not match.`)) this.entries.push({ key, value });
    }

    /**
     * Compares a value with the snapshot written in a `toMatchInlineSnapshot` call.
     *
     * @param received - The value
     * @param inline - The text of the call, absent when the call has none yet
     * @param location - The line and column of the call in the bundle
     *
     * @throws Error - A `SnapshotError` with the diff, when the value does not match and `update` is off
     *
     * @example
     * ```ts
     * snapshots.matchInline('abc', '"abc"', [ 40, 19 ]); // passes
     * snapshots.matchInline('abc', undefined, [ 40, 19 ]); // records the snapshot, which the main process writes into the call
     * ```
     *
     * @since 2.0.0
     */

    matchInline(received: unknown, inline: string | undefined, location: [ number, number ]): void {
        const value = serialize(received).join('\n');
        const stored = inline === undefined ? undefined : dedent(inline);
        if (this.rewrite(stored, value, 'Inline snapshot does not match.')) this.inline.push({ line: location[0], column: location[1], value });
    }

    /**
     * Lists the stored snapshots that no test checked.
     *
     * @param unfinished - The full names of the tests that did not pass, or did not run
     * @returns The keys, in the order of the snapshot file
     *
     * @remarks
     * A key starts with the full name of its test, so a key of an unfinished test is left out:
     * its test was skipped, filtered out, or failed before it reached its snapshot, which is still valid.
     * What remains belongs to a test that no longer exists, or to a snapshot that its test no longer takes.
     *
     * @example
     * ```ts
     * snapshots.obsolete([]);                   // [ 'math > old name 1' ]
     * snapshots.obsolete([ 'math > old name' ]); // []
     * ```
     *
     * @since 2.0.0
     */

    obsolete(unfinished: Array<string>): Array<string> {
        return Object.keys(this.stored).filter(key => !this.checked.has(key) && !unfinished.some(name => key.startsWith(`${ name } `) || key.startsWith(`${ name }: `)));
    }

    /**
     * Decides whether a snapshot is written, and fails a mismatch.
     *
     * @param stored - The stored snapshot, absent when there is none
     * @param value - The serialized value
     * @param message - The message of the failure
     * @returns Whether the value is written as the snapshot
     *
     * @throws Error - A `SnapshotError` with the diff, when the value does not match and `update` is off
     *
     * @remarks
     * A passing comparison runs through `expect`, so every snapshot counts toward `expect.assertions`.
     *
     * @since 2.0.0
     */

    private rewrite(stored: string | undefined, value: string, message: string): boolean {
        if (stored !== undefined && stored !== value && !this.update) {
            throw Object.assign(new Error(`${ message }\n${ diffComponent(stored, value) }`), { name: 'SnapshotError' });
        }

        expect(value).toBe(value);

        return stored !== value;
    }
}

/**
 * Removes the indentation that every line of an inline snapshot shares, and the blank lines around it.
 *
 * @param text - The text of the call
 * @returns The snapshot
 *
 * @remarks
 * xJet writes an inline snapshot indented under its call, so the comparison must not depend on that indentation.
 *
 * @example
 * ```ts
 * dedent('\n    Object {\n      a: 1\n    }\n'); // 'Object {\n  a: 1\n}'
 * ```
 *
 * @since 2.0.0
 */

export function dedent(text: string): string {
    const lines = text.replace(/^\s*\n|\n\s*$/g, '').split('\n');
    const indent = Math.min(...lines.filter(line => line.trim()).map(line => line.length - line.trimStart().length));

    return lines.map(line => line.slice(Number.isFinite(indent) ? indent : 0)).join('\n');
}
