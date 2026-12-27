/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { InlineEditInterface } from '@providers/interfaces/snapshot-provider.interface';
import type { SnapshotEntryInterface } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { basename, dirname, join } from 'path';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';

/**
 * The call whose argument an inline snapshot is written into.
 *
 * @since 2.0.0
 */

const INLINE_CALL = 'toMatchInlineSnapshot(';

/**
 * Returns the snapshot file of a spec, `__snapshots__/<name>.snap` next to it.
 *
 * @param spec - The absolute path of the spec
 * @returns The absolute path of its snapshot file
 *
 * @example
 * ```ts
 * snapshotFile('/app/src/a.spec.ts'); // '/app/src/__snapshots__/a.spec.ts.snap'
 * ```
 *
 * @since 2.0.0
 */

export function snapshotFile(spec: string): string {
    return join(dirname(spec), '__snapshots__', `${ basename(spec) }.snap`);
}

/**
 * Reads the snapshots of a snapshot file.
 *
 * @param file - The absolute path of the snapshot file
 * @returns The snapshots by key, empty when the file does not exist
 *
 * @remarks
 * A snapshot file is JSON, one key for each snapshot, which keeps its diffs readable in review.
 *
 * @example
 * ```ts
 * readSnapshots('/app/src/__snapshots__/a.spec.ts.snap'); // { 'math > adds 1': '3' }
 * ```
 *
 * @since 2.0.0
 */

export function readSnapshots(file: string): Record<string, string> {
    return existsSync(file) ? <Record<string, string>> JSON.parse(readFileSync(file, 'utf8')) : {};
}

/**
 * Merges snapshots into a snapshot file, which is created when it does not exist, and removes obsolete ones.
 *
 * @param file - The absolute path of the snapshot file
 * @param entries - The snapshots that a suite wrote or rewrote
 * @param remove - The keys to delete, the obsolete snapshots that `-u` removes
 * @returns The keys that were new, and the keys that already had a snapshot
 *
 * @remarks
 * The keys are sorted, so the file stays the same however the tests ran.
 * Nothing is written when there is nothing to change, and a file left without snapshots is deleted.
 *
 * @example
 * ```ts
 * writeSnapshots(file, [{ key: 'math > adds 1', value: '3' }]); // { written: [ 'math > adds 1' ], updated: [] }
 * writeSnapshots(file, [], [ 'math > old 1' ]);                 // { written: [], updated: [] }, without math > old 1
 * ```
 *
 * @since 2.0.0
 */

export function writeSnapshots(file: string, entries: Array<SnapshotEntryInterface>, remove: Array<string> = []): { written: Array<string>; updated: Array<string> } {
    if (!entries.length && !remove.length) return { written: [], updated: [] };

    const snapshots = readSnapshots(file);
    const updated = entries.filter(entry => entry.key in snapshots).map(entry => entry.key);
    for (const { key, value } of entries) snapshots[key] = value;
    for (const key of remove) delete snapshots[key];

    const sorted = Object.entries(snapshots).sort(([ a ], [ b ]) => a.localeCompare(b));
    if (sorted.length) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, `${ JSON.stringify(Object.fromEntries(sorted), null, 4) }\n`);
    } else {
        rmSync(file, { force: true });
    }

    return { written: entries.map(entry => entry.key).filter(key => !updated.includes(key)), updated };
}

/**
 * Writes inline snapshots into the `toMatchInlineSnapshot` calls of their source files.
 *
 * @param edits - The snapshots with the place of their call in the sources
 * @returns How many calls were written
 *
 * @remarks
 * The call is looked up from the place that the source map gave, and its argument,
 * empty, a template literal, or a quoted string, is replaced by a template literal that holds the snapshot.
 * A snapshot of one line stays on the line of the call, and a longer one is indented under it.
 * The edits of a file apply from its end to its start, so each one keeps the offsets of the ones before it.
 * A place where no call is found is skipped.
 *
 * @example
 * ```ts
 * writeInlineSnapshots([{ file: '/app/a.spec.ts', line: 3, column: 15, value: '"abc"' }]); // 1
 * ```
 *
 * @since 2.0.0
 */

export function writeInlineSnapshots(edits: Array<InlineEditInterface>): number {
    let count = 0;
    for (const file of new Set(edits.map(edit => edit.file))) {
        let text = readFileSync(file, 'utf8');
        const spans = edits.filter(edit => edit.file === file).map(edit => ({ ...argumentSpan(text, edit), value: edit.value }))
            .filter(span => span.start >= 0)
            .sort((a, b) => b.start - a.start);

        for (const { start, end, indent, value } of spans) {
            text = `${ text.slice(0, start) }${ literal(value, indent) }${ text.slice(end) }`;
            count++;
        }

        writeFileSync(file, text);
    }

    return count;
}

/**
 * Finds the argument of the `toMatchInlineSnapshot` call at a place of a source.
 *
 * @param text - The source
 * @param edit - The place of the call
 * @returns The start and end of the argument, and the indentation of the line of the call, or a start of `-1`
 *
 * @remarks
 * The search starts a little before the column, since a stack frame can point at the start of the method name
 * or at the start of the expression, and it stays on the line of the call.
 *
 * @since 2.0.0
 */

function argumentSpan(text: string, edit: InlineEditInterface): { start: number; end: number; indent: string } {
    let lineStart = 0;
    for (let line = 1; line < edit.line && lineStart >= 0; line++) lineStart = text.indexOf('\n', lineStart) + 1;
    const lineEnd = text.indexOf('\n', lineStart) < 0 ? text.length : text.indexOf('\n', lineStart);
    const call = text.slice(lineStart, lineEnd).indexOf(INLINE_CALL, Math.max(0, edit.column - 1 - INLINE_CALL.length));
    const found = call < 0 ? text.slice(lineStart, lineEnd).indexOf(INLINE_CALL) : call;
    if (found < 0) return { start: -1, end: -1, indent: '' };

    const start = lineStart + found + INLINE_CALL.length;
    let end = start;
    while (/\s/.test(text[end] ?? '')) end++;
    const quote = text[end];
    if (quote === '`' || quote === '\'' || quote === '"') {
        for (end++; end < text.length && text[end] !== quote; end++) if (text[end] === '\\') end++;
        end++;
        while (/\s/.test(text[end] ?? '')) end++;
    }

    return { start, end, indent: /^\s*/.exec(text.slice(lineStart, lineEnd))![0] };
}

/**
 * Writes a snapshot as a template literal.
 *
 * @param value - The snapshot
 * @param indent - The indentation of the line of the call
 * @returns The template literal
 *
 * @remarks
 * Backslashes, backticks, and `${` are escaped, so the literal holds the snapshot as it is.
 *
 * @example
 * ```ts
 * literal('"abc"', '    '); // '`"abc"`'
 * ```
 *
 * @since 2.0.0
 */

function literal(value: string, indent: string): string {
    const escaped = value.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
    if (!escaped.includes('\n')) return `\`${ escaped }\``;

    return `\`\n${ escaped.split('\n').map(line => `${ indent }    ${ line }`).join('\n') }\n${ indent }\``;
}
