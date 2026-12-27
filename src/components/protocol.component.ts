/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageFileInterface, ErrorPayloadInterface, EventType } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { Struct } from '@remotex-labs/xstruct';
import { EventKind } from '@constants/protocol.constant';
import { toPayload } from '@runtime/components/error.component';

/**
 * The structs of the event kinds, built on first use.
 *
 * @since 2.0.0
 */

let eventStructs: Record<EventKind, Struct> | undefined;

/**
 * Returns the struct of each event kind, every one starting with the `kind` byte and the suite id.
 *
 * @returns The structs, by event kind
 *
 * @remarks
 * The structs are built on the first call and kept, so importing the protocol runs nothing.
 * The flags of `start` share one byte, and the variable text lives on the heap,
 * so a passing test costs 22 bytes on the wire.
 * Errors are a pointer to a list of structs, empty when there are none.
 * An error adds its compared values, empty when it has none, and a flat list of its causes.
 * A coverage position is a group of two numbers, and a function a struct,
 * since xStruct holds no tuple with a string in it.
 * The counts use `*(u32le[1])`, the tightest list that xStruct holds without a pointer for each count,
 * which decodes as a list of one-count groups that {@link decodeEvent} flattens.
 *
 * @example
 * ```ts
 * structs()[EventKind.End].size; // 22
 * ```
 *
 * @since 2.0.0
 */

function structs(): Record<EventKind, Struct> {
    if (eventStructs) return eventStructs;

    const error = { name: '*utf8', message: '*utf8', stack: '*utf8' } as const;
    const causes = { kind: <const> 0, type: new Struct(error), shape: [ 0 ] };
    const errors = { kind: <const> 0, type: new Struct<ErrorPayloadInterface>({ ...error, expected: '*utf8', actual: '*utf8', causes }), shape: [ 0 ] };
    const meta = new Struct({
        branches: '*(u32le[2])',
        statements: '*(u32le[2])',
        functions: { kind: 0, type: new Struct({ name: '*utf8', line: 'u32le', column: 'u32le' }), shape: [ 0 ] }
    });

    const file = new Struct({ path: '*utf8', meta, statements: '*(u32le[1])', functions: '*(u32le[1])', branches: '*(u32le[1])' });

    return eventStructs = {
        [EventKind.Start]: new Struct({
            kind: 'u8',
            suite: 'u32le',
            id: 'u32le',
            parent: 'u32le',
            describe: 'u8:1',
            skip: 'u8:1',
            only: 'u8:1',
            todo: 'u8:1',
            failing: 'u8:1',
            line: 'u32le',
            column: 'u32le',
            name: '*utf8'
        }),
        [EventKind.End]: new Struct({ kind: 'u8', suite: 'u32le', id: 'u32le', status: 'u8', duration: 'f64le', errors }),
        [EventKind.Log]: new Struct({ kind: 'u8', suite: 'u32le', id: 'u32le', level: 'u8', line: 'u32le', column: 'u32le', message: '*utf8' }),
        [EventKind.Done]: new Struct({ kind: 'u8', suite: 'u32le', duration: 'f64le', errors }),
        [EventKind.Coverage]: new Struct({ kind: 'u8', suite: 'u32le', files: { kind: 0, type: file, shape: [ 0 ] } }),
        [EventKind.Snapshot]: new Struct({
            kind: 'u8',
            suite: 'u32le',
            entries: { kind: 0, type: new Struct({ key: '*utf8', value: '*utf8' }), shape: [ 0 ] },
            inline: { kind: 0, type: new Struct({ line: 'u32le', column: 'u32le', value: '*utf8' }), shape: [ 0 ] },
            obsolete: { kind: 0, type: new Struct({ key: '*utf8' }), shape: [ 0 ] }
        })
    };
}

/**
 * A function position as xStruct decodes it, before it becomes the tuple of xjet-coverage.
 *
 * @since 2.0.0
 */

type FunctionMetaType = { name: string; line: number; column: number };

/**
 * Puts a lone position back into its list, since xStruct reads a list of one group as that group.
 *
 * @param list - The positions as xStruct decoded them
 * @returns The positions, one pair each
 *
 * @remarks
 * A list of one pair decodes as the pair itself, whose first item is a number rather than a pair.
 *
 * @since 2.0.0
 */

function pairs(list: Array<[ number, number ]> | [ number, number ]): Array<[ number, number ]> {
    return typeof list[0] === 'number' ? [ <[ number, number ]> list ] : <Array<[ number, number ]>> list;
}

/**
 * Encodes an event into the bytes that the protocol sends.
 *
 * @param event - The event
 * @returns The bytes of the event, its first byte the kind
 *
 * @remarks
 * A field that the event leaves out goes on the wire as `0`, an empty string, or an empty list.
 *
 * @example
 * ```ts
 * const bytes = encodeEvent({
 *     kind: EventKind.End, suite: 1, id: 2, status: TestStatus.Passed, duration: 0.4, errors: []
 * });
 * bytes.length; // 22
 * ```
 *
 * @since 2.0.0
 */

export function encodeEvent(event: EventType): Buffer {
    if (event.kind === EventKind.Snapshot) return structs()[event.kind].toBuffer({ ...event, obsolete: event.obsolete.map(key => ({ key })) });
    if (event.kind !== EventKind.Coverage) return structs()[event.kind].toBuffer(event);

    return structs()[event.kind].toBuffer({
        ...event,
        files: event.files.map(file => ({
            ...file, meta: { ...file.meta, functions: file.meta.functions.map(([ name, line, column ]) => ({ name, line, column })) }
        }))
    });
}

/**
 * Encodes the end of a suite that failed with an error, for a runner whose environment could not run the suite.
 *
 * @param error - What went wrong, an error or any thrown value
 * @param suite - The suite id that `dispatch` received
 * @returns The bytes of a `done` event that carries the error
 *
 * @remarks
 * A runner hands the bytes to the `onMessage` callback of `connect`, as it does with the events of the environment.
 * xJet then ends the suite at once and reports it as failed with the error,
 * rather than waiting for `dispatchTimeout`.
 * Use it when the environment rejects the script, loses the connection, or reports that the spec failed to load.
 *
 * @example
 * ```ts
 * dispatch: async (suite, suiteId, path) => {
 *     try {
 *         await sandbox.run(suite, path);
 *     } catch (error) {
 *         onMessage(encodeError(error, suiteId));
 *     }
 * }
 * ```
 *
 * @see encodeEvent
 * @since 2.0.0
 */

export function encodeError(error: unknown, suite: number): Buffer {
    return encodeEvent({ kind: EventKind.Done, suite, duration: 0, errors: [ toPayload(error) ] });
}

/**
 * Restores the optional fields of a decoded error.
 *
 * @param error - The error as xStruct decoded it
 * @returns The error, with its causes as a list and without the fields that it left empty
 *
 * @remarks
 * xStruct writes an absent text field as an empty string and decodes a list of one item as the item itself,
 * so an empty `expected`, `actual`, or `causes` means that the error had none.
 *
 * @since 2.0.0
 */

function errorOf({ expected, actual, causes, ...error }: ErrorPayloadInterface): ErrorPayloadInterface {
    const list = (<Array<ErrorPayloadInterface>> []).concat(causes ?? []);

    return { ...error, ...expected || actual ? { expected, actual } : {}, ...list.length ? { causes: list } : {} };
}

/**
 * Decodes the bytes of one event, from a worker or a remote runner.
 *
 * @param data - The bytes that {@link encodeEvent} gave
 * @returns The event, or `undefined` for bytes that are not one
 *
 * @remarks
 * A remote environment may send other output on the same connection,
 * so bytes of an unknown kind, too short, or text give `undefined` rather than throwing.
 * xStruct reads a list of one as its lone element, so a lone error, file, or snapshot is put back into a list,
 * the counts of a file are flattened out of their groups, and a lone position is put back into its list.
 *
 * @example
 * ```ts
 * decodeEvent(encodeEvent(event)); // the same event
 * decodeEvent('hello');           // undefined
 * ```
 *
 * @see encodeEvent
 * @since 2.0.0
 */

export function decodeEvent(data: string | Uint8Array): EventType | undefined {
    if (typeof data === 'string') return undefined;
    const struct = structs()[<EventKind> data[0]];
    if (!struct) return undefined;

    try {
        const event = <EventType> struct.toObject(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
        if ('errors' in event) event.errors = (<Array<ErrorPayloadInterface>> []).concat(event.errors).map(errorOf);
        if (event.kind === EventKind.Snapshot) {
            const obsolete = (<Array<{ key: string }>> []).concat(<Array<{ key: string }>> <unknown> event.obsolete).map(({ key }) => key);
            Object.assign(event, { entries: [ event.entries ].flat(), inline: [ event.inline ].flat(), obsolete });
        }
        if ('files' in event) event.files = (<Array<CoverageFileInterface>> []).concat(event.files).map(({ path, meta, statements, functions, branches }) => ({
            path,
            meta: {
                statements: pairs(meta.statements),
                branches: pairs(meta.branches),
                functions: (<Array<FunctionMetaType>> []).concat(<FunctionMetaType> <unknown> meta.functions).map(({ name, line, column }) => [ name, line, column ])
            },
            statements: statements.flat(),
            functions: functions.flat(),
            branches: branches.flat()
        }));

        return event;
    } catch {
        return undefined;
    }
}
