/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { EventKind, LogLevel, TestStatus } from '@constants/protocol.constant';

/**
 * An error that a test, a hook, or the loading of a spec threw.
 *
 * @remarks
 * The stack is the one of the bundled script,
 * which the main process maps back to the sources with the source map of the spec.
 * A failed comparison adds the two values it compared, and an error with a `cause` or nested errors lists them in `causes`.
 *
 * @example
 * ```ts
 * const error: ErrorPayloadInterface = { name: 'TypeError', message: 'x is not a function', stack: '' };
 * ```
 *
 * @since 2.0.0
 */

export interface ErrorPayloadInterface {
    /**
     * The name of the error, such as `TypeError`.
     *
     * @example
     * ```ts
     * error.name; // 'TypeError'
     * ```
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The message of the error, the formatted diff of a failed `expect` included.
     *
     * @example
     * ```ts
     * error.message; // 'x is not a function'
     * ```
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The stack of the error in the bundled script, empty when the error had none.
     *
     * @example
     * ```ts
     * error.stack; // 'TypeError: x is not a function\n    at /app/src/a.spec.ts:40:5'
     * ```
     *
     * @since 2.0.0
     */

    stack: string;

    /**
     * The expected value of a failed comparison, serialized as `expect` prints it.
     *
     * @remarks
     * Set only when the matcher compared two values, such as `toBe` or `toEqual`,
     * so an IDE can show the two values side by side.
     *
     * @example
     * ```ts
     * error.expected; // 'Object {\n  a: 2\n}'
     * ```
     *
     * @since 2.0.0
     */

    expected?: string;

    /**
     * The received value of a failed comparison, serialized as `expect` prints it.
     *
     * @remarks
     * It is set together with {@link ErrorPayloadInterface.expected}.
     *
     * @example
     * ```ts
     * error.actual; // 'Object {\n  a: 1\n}'
     * ```
     *
     * @since 2.0.0
     */

    actual?: string;

    /**
     * The errors behind this one: its `cause` chain, then the errors of an `AggregateError`.
     *
     * @remarks
     * The list is flat, so a cause carries only its name, its message, and its stack,
     * and the causes of a cause follow it in the same list.
     *
     * @example
     * ```ts
     * error.causes; // [ { name: 'Error', message: 'ECONNREFUSED', stack: '...' } ]
     * ```
     *
     * @since 2.0.0
     */

    causes?: Array<ErrorPayloadInterface>;
}

/**
 * The fields that every event carries.
 *
 * @remarks
 * They are the first bytes of every event on the wire, so a reader can pick the struct and the suite first.
 *
 * @since 2.0.0
 */

interface BaseEventInterface {
    /**
     * The kind of the event, which picks its struct.
     *
     * @since 2.0.0
     */

    kind: EventKind;

    /**
     * The id that xJet gave the suite when it dispatched it.
     *
     * @since 2.0.0
     */

    suite: number;
}

/**
 * Sent when a test or a `describe` starts, the only event that carries its name and location.
 *
 * @remarks
 * The later events of the same node name it by `id` alone.
 * The flags are `1` when set and `0` otherwise.
 *
 * @example
 * ```ts
 * const event: StartEventInterface = {
 *     kind: EventKind.Start, suite: 1, id: 2, parent: 1, describe: 0,
 *     skip: 0, only: 0, todo: 0, failing: 0, line: 40, column: 5, name: 'reads'
 * };
 * ```
 *
 * @since 2.0.0
 */

export interface StartEventInterface extends BaseEventInterface {
    /**
     * The kind of the event, always `start`.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.Start
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.Start;

    /**
     * The id of the node, unique in its suite and never `0`.
     *
     * @example
     * ```ts
     * event.id; // 2
     * ```
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The id of the enclosing `describe`, `0` for the top of the spec.
     *
     * @example
     * ```ts
     * event.parent; // 1
     * ```
     *
     * @since 2.0.0
     */

    parent: number;

    /**
     * Whether the node is a `describe` rather than a test.
     *
     * @example
     * ```ts
     * event.describe; // 0 for a test
     * ```
     *
     * @since 2.0.0
     */

    describe: number;

    /**
     * Whether the node was declared with `skip`.
     *
     * @example
     * ```ts
     * event.skip; // 1 for test.skip
     * ```
     *
     * @since 2.0.0
     */

    skip: number;

    /**
     * Whether the node was declared with `only`.
     *
     * @example
     * ```ts
     * event.only; // 1 for test.only
     * ```
     *
     * @since 2.0.0
     */

    only: number;

    /**
     * Whether the test was declared with `todo`.
     *
     * @example
     * ```ts
     * event.todo; // 1 for test.todo
     * ```
     *
     * @since 2.0.0
     */

    todo: number;

    /**
     * Whether the test was declared with `failing`.
     *
     * @example
     * ```ts
     * event.failing; // 1 for test.failing
     * ```
     *
     * @since 2.0.0
     */

    failing: number;

    /**
     * The line of the declaration in the bundled script, counted from 1.
     *
     * @example
     * ```ts
     * event.line; // 40
     * ```
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The column of the declaration in the bundled script, counted from 1.
     *
     * @example
     * ```ts
     * event.column; // 5
     * ```
     *
     * @since 2.0.0
     */

    column: number;

    /**
     * The name of the node, as the spec wrote it.
     *
     * @example
     * ```ts
     * event.name; // 'reads'
     * ```
     *
     * @since 2.0.0
     */

    name: string;
}

/**
 * Sent when a test or a `describe` ends.
 *
 * @remarks
 * The `end` of a `describe` carries the errors of its `afterAll`, which the runner adds to the suite.
 *
 * @example
 * ```ts
 * const event: EndEventInterface = {
 *     kind: EventKind.End, suite: 1, id: 2, status: TestStatus.Passed, duration: 0.4, errors: []
 * };
 * ```
 *
 * @since 2.0.0
 */

export interface EndEventInterface extends BaseEventInterface {
    /**
     * The kind of the event, always `end`.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.End
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.End;

    /**
     * The id of the node, as its `start` event gave it.
     *
     * @example
     * ```ts
     * event.id; // 2
     * ```
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The result of the node.
     *
     * @example
     * ```ts
     * event.status; // TestStatus.Passed
     * ```
     *
     * @since 2.0.0
     */

    status: TestStatus;

    /**
     * How long the node ran, in milliseconds.
     *
     * @example
     * ```ts
     * event.duration; // 0.4
     * ```
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The errors that failed the node, empty when it passed.
     *
     * @example
     * ```ts
     * event.errors; // []
     * ```
     *
     * @since 2.0.0
     */

    errors: Array<ErrorPayloadInterface>;
}

/**
 * Sent for every console call of a spec.
 *
 * @remarks
 * The worker sends every call, and the main process leaves out the ones below the `logLevel` of the run.
 *
 * @example
 * ```ts
 * const event: LogEventInterface = {
 *     kind: EventKind.Log, suite: 1, id: 2, level: LogLevel.Info, line: 41, column: 9, message: 'ready'
 * };
 * ```
 *
 * @since 2.0.0
 */

export interface LogEventInterface extends BaseEventInterface {
    /**
     * The kind of the event, always `log`.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.Log
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.Log;

    /**
     * The id of the node that was running, `0` outside any test.
     *
     * @example
     * ```ts
     * event.id; // 2
     * ```
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The level of the console method.
     *
     * @example
     * ```ts
     * event.level; // LogLevel.Warn for console.warn
     * ```
     *
     * @since 2.0.0
     */

    level: LogLevel;

    /**
     * The line of the console call in the bundled script, counted from 1.
     *
     * @example
     * ```ts
     * event.line; // 41
     * ```
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The column of the console call in the bundled script, counted from 1.
     *
     * @example
     * ```ts
     * event.column; // 9
     * ```
     *
     * @since 2.0.0
     */

    column: number;

    /**
     * The formatted message.
     *
     * @example
     * ```ts
     * event.message; // 'ready 3'
     * ```
     *
     * @since 2.0.0
     */

    message: string;
}

/**
 * Sent once when a suite ends, the last event of a suite.
 *
 * @remarks
 * The suite ends when it arrives, so the worker stops at once and a remote runner stops waiting.
 * {@link encodeError} builds one for a runner whose environment could not run the suite.
 *
 * @example
 * ```ts
 * const event: DoneEventInterface = { kind: EventKind.Done, suite: 1, duration: 40, errors: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface DoneEventInterface extends BaseEventInterface {
    /**
     * The kind of the event, always `done`.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.Done
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.Done;

    /**
     * How long the whole suite ran, in milliseconds.
     *
     * @example
     * ```ts
     * event.duration; // 40
     * ```
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The errors outside any test, such as a spec that throws while it loads.
     *
     * @example
     * ```ts
     * event.errors; // [ { name: 'ReferenceError', message: 'x is not defined', stack: '...' } ]
     * ```
     *
     * @since 2.0.0
     */

    errors: Array<ErrorPayloadInterface>;
}

/**
 * The source positions that the counters of one file line up with, as xjet-coverage records them.
 *
 * @remarks
 * Every position is a 1-based line and column in the original code.
 * Each list lines up index by index with the counts of the same name in {@link CoverageFileInterface}.
 *
 * @example
 * ```ts
 * const meta: CoverageMetaInterface = { statements: [ [ 1, 0 ] ], functions: [ [ 'add', 1, 0 ] ], branches: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageMetaInterface {
    /**
     * The line and column of each statement.
     *
     * @example
     * ```ts
     * meta.statements; // [ [ 1, 0 ], [ 2, 4 ] ]
     * ```
     *
     * @since 2.0.0
     */

    statements: Array<[ number, number ]>;

    /**
     * The name, line, and column of each function.
     *
     * @example
     * ```ts
     * meta.functions; // [ [ 'add', 1, 0 ] ]
     * ```
     *
     * @since 2.0.0
     */

    functions: Array<[ string, number, number ]>;

    /**
     * The line and column where each branch arm starts.
     *
     * @example
     * ```ts
     * meta.branches; // [ [ 3, 8 ], [ 3, 14 ] ]
     * ```
     *
     * @since 2.0.0
     */

    branches: Array<[ number, number ]>;
}

/**
 * The counters of one instrumented file after a suite ran, with their source positions.
 *
 * @remarks
 * The positions travel with the counts, as Jest sends them,
 * so the `add` method of the xjet-coverage collector takes the file as it is.
 * A later version may keep them in the main process, where the build records them, and send the counts alone.
 *
 * @example
 * ```ts
 * const file: CoverageFileInterface = { path: '/app/add.ts', meta, statements: [ 3 ], functions: [ 3 ], branches: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageFileInterface {
    /**
     * The absolute path of the source file.
     *
     * @example
     * ```ts
     * file.path; // '/app/src/add.ts'
     * ```
     *
     * @since 2.0.0
     */

    path: string;

    /**
     * The source positions of the counters.
     *
     * @example
     * ```ts
     * file.meta; // { statements: [ [ 1, 0 ] ], functions: [ [ 'add', 1, 0 ] ], branches: [] }
     * ```
     *
     * @since 2.0.0
     */

    meta: CoverageMetaInterface;

    /**
     * How many times each statement ran.
     *
     * @example
     * ```ts
     * file.statements; // [ 3, 0 ]
     * ```
     *
     * @since 2.0.0
     */

    statements: Array<number>;

    /**
     * How many times each function was called.
     *
     * @example
     * ```ts
     * file.functions; // [ 3 ]
     * ```
     *
     * @since 2.0.0
     */

    functions: Array<number>;

    /**
     * How many times each branch arm ran.
     *
     * @example
     * ```ts
     * file.branches; // [ 2, 1 ]
     * ```
     *
     * @since 2.0.0
     */

    branches: Array<number>;
}

/**
 * Sent once before `done` when the run collects coverage, with the counters of every file that the suite loaded.
 *
 * @remarks
 * The main process adds the files of every suite to one coverage collector, which the report reads.
 *
 * @example
 * ```ts
 * const event: CoverageEventInterface = { kind: EventKind.Coverage, suite: 1, files: [ file ] };
 * ```
 *
 * @since 2.0.0
 */

export interface CoverageEventInterface extends BaseEventInterface {
    /**
     * The kind of the event, always `coverage`.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.Coverage
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.Coverage;

    /**
     * The counters of each instrumented file.
     *
     * @example
     * ```ts
     * event.files; // [ { path: '/app/src/add.ts', statements: [ 3 ], ... } ]
     * ```
     *
     * @since 2.0.0
     */

    files: Array<CoverageFileInterface>;
}

/**
 * One snapshot that a suite wrote to its snapshot file, by key.
 *
 * @remarks
 * The key is the full name of the test and a counter, as Jest names snapshots.
 *
 * @example
 * ```ts
 * const entry: SnapshotEntryInterface = { key: 'math > adds 1', value: '3' };
 * ```
 *
 * @since 2.0.0
 */

export interface SnapshotEntryInterface {
    /**
     * The key of the snapshot, such as `math > adds 1`.
     *
     * @example
     * ```ts
     * entry.key; // 'math > adds 1'
     * ```
     *
     * @since 2.0.0
     */

    key: string;

    /**
     * The serialized value.
     *
     * @example
     * ```ts
     * entry.value; // '3'
     * ```
     *
     * @since 2.0.0
     */

    value: string;
}

/**
 * One inline snapshot that a suite wrote, at the call that takes it.
 *
 * @remarks
 * The line and column are those of the call in the bundle,
 * which the main process maps back to the source before it writes the value into the call.
 *
 * @example
 * ```ts
 * const inline: InlineSnapshotInterface = { line: 40, column: 19, value: '"abc"' };
 * ```
 *
 * @since 2.0.0
 */

export interface InlineSnapshotInterface {
    /**
     * The line of the call in the bundle, counted from 1.
     *
     * @example
     * ```ts
     * inline.line; // 40
     * ```
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The column of the call in the bundle, counted from 1.
     *
     * @example
     * ```ts
     * inline.column; // 19
     * ```
     *
     * @since 2.0.0
     */

    column: number;

    /**
     * The serialized value.
     *
     * @example
     * ```ts
     * inline.value; // '"abc"'
     * ```
     *
     * @since 2.0.0
     */

    value: string;
}

/**
 * Sent once before `done` when the suite wrote or updated snapshots, or left stored ones unchecked.
 *
 * @remarks
 * Snapshots travel with the events, so a remote runner writes them too, and the main process owns every file.
 *
 * @example
 * ```ts
 * const event: SnapshotEventInterface = { kind: EventKind.Snapshot, suite: 1, entries: [ entry ], inline: [], obsolete: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface SnapshotEventInterface extends BaseEventInterface {
    /**
     * The kind of the event.
     *
     * @example
     * ```ts
     * event.kind; // EventKind.Snapshot
     * ```
     *
     * @since 2.0.0
     */

    kind: EventKind.Snapshot;

    /**
     * The snapshots of the snapshot file that the suite wrote or updated.
     *
     * @example
     * ```ts
     * event.entries; // [ { key: 'math > adds 1', value: '3' } ]
     * ```
     *
     * @since 2.0.0
     */

    entries: Array<SnapshotEntryInterface>;

    /**
     * The inline snapshots that the suite wrote or updated.
     *
     * @example
     * ```ts
     * event.inline; // [ { line: 40, column: 19, value: '"abc"' } ]
     * ```
     *
     * @since 2.0.0
     */

    inline: Array<InlineSnapshotInterface>;

    /**
     * The keys of the snapshot file that no test of the suite checked, such as the snapshots of a renamed test.
     *
     * @remarks
     * A key that belongs to a test that did not pass, or did not run, is left out,
     * since its snapshot was only unchecked this time.
     * A suite that ended with an error reports none.
     *
     * @example
     * ```ts
     * event.obsolete; // [ 'math > old name 1' ]
     * ```
     *
     * @since 2.0.0
     */

    obsolete: Array<string>;
}

/**
 * Any event of the protocol, narrowed by `kind`.
 *
 * @remarks
 * {@link encodeEvent} turns one into bytes, and {@link decodeEvent} turns the bytes back into it.
 *
 * @example
 * ```ts
 * if (event.kind === EventKind.End) event.status; // TestStatus, narrowed by the kind
 * ```
 *
 * @since 2.0.0
 */

export type EventType = StartEventInterface | EndEventInterface | LogEventInterface | DoneEventInterface | CoverageEventInterface | SnapshotEventInterface;
