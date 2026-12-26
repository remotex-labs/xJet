/**
 * The kind of an event, its first byte on the wire.
 *
 * @remarks
 * It picks the struct that decodes the rest of the event.
 * `0` is never sent, so a buffer of zeros never decodes as an event.
 *
 * @example
 * ```ts
 * encodeEvent(event)[0]; // EventKind.End for an end event
 * ```
 *
 * @since 2.0.0
 */

export const enum EventKind {
    /**
     * A test or a `describe` starts.
     *
     * @since 2.0.0
     */

    Start = 1,

    /**
     * A test or a `describe` ends.
     *
     * @since 2.0.0
     */

    End = 2,

    /**
     * A console call of the spec.
     *
     * @since 2.0.0
     */

    Log = 3,

    /**
     * The suite ends, the last event of a suite.
     *
     * @since 2.0.0
     */

    Done = 4,

    /**
     * The coverage counters of the suite, sent before `done`.
     *
     * @since 2.0.0
     */

    Coverage = 5,

    /**
     * The snapshots that the suite wrote or updated, sent before `done`.
     *
     * @since 2.0.0
     */

    Snapshot = 6
}

/**
 * The result of a test or a `describe` that its `end` event reports.
 *
 * @remarks
 * The runner turns each value into its name, such as `passed`, before the reporters see it.
 *
 * @example
 * ```ts
 * event.status === TestStatus.Failed; // true for a failed test
 * ```
 *
 * @since 2.0.0
 */

export const enum TestStatus {
    /**
     * The node ran without an error.
     *
     * @since 2.0.0
     */

    Passed = 0,

    /**
     * The node or one of its hooks threw, or a `failing` test passed.
     *
     * @since 2.0.0
     */

    Failed = 1,

    /**
     * The node did not run, because of `skip`, `only`, `filter`, or `exact`.
     *
     * @since 2.0.0
     */

    Skipped = 2,

    /**
     * The test was declared with `todo`.
     *
     * @since 2.0.0
     */

    Todo = 3
}

/**
 * The level of a `log` event, from the console method that wrote it.
 *
 * @remarks
 * `console.log` and `console.info` both write at `Info`, and `console.trace` writes at `Debug`.
 *
 * @example
 * ```ts
 * event.level === LogLevel.Warn; // true for console.warn
 * ```
 *
 * @since 2.0.0
 */

export const enum LogLevel {
    /**
     * The level of `console.debug` and `console.trace`.
     *
     * @since 2.0.0
     */

    Debug = 0,

    /**
     * The level of `console.log` and `console.info`.
     *
     * @since 2.0.0
     */

    Info = 1,

    /**
     * The level of `console.warn`.
     *
     * @since 2.0.0
     */

    Warn = 2,

    /**
     * The level of `console.error`.
     *
     * @since 2.0.0
     */

    Error = 3
}
