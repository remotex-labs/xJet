/**
 * One frame of a stack, in the sources when the spec's source map covers it.
 *
 * @remarks
 * {@link StackProvider} gives a frame of the bundle the place that the source map names,
 * and keeps the place of any other frame as the stack gave it.
 *
 * @example
 * ```ts
 * const frame: FrameInterface = { fn: 'reads', file: '/app/src/a.spec.ts', line: 12, column: 9 };
 * ```
 *
 * @since 2.0.0
 */

export interface FrameInterface {
    /**
     * The name of the function, empty when it has none.
     *
     * @example
     * ```ts
     * frame.fn; // 'reads'
     * ```
     *
     * @since 2.0.0
     */

    fn: string;

    /**
     * The absolute path of the file.
     *
     * @example
     * ```ts
     * frame.file; // '/app/src/a.spec.ts'
     * ```
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The line, counted from 1.
     *
     * @example
     * ```ts
     * frame.line; // 12
     * ```
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The column, counted from 1.
     *
     * @example
     * ```ts
     * frame.column; // 9
     * ```
     *
     * @since 2.0.0
     */

    column: number;
}

/**
 * An error whose stack was mapped back to the sources.
 *
 * @remarks
 * It keeps the name, the message, and the compared values of the error, replaces the stack text with parsed frames,
 * and resolves each cause the same way.
 *
 * @example
 * ```ts
 * const error: ResolvedErrorInterface = { name: 'TypeError', message: 'x is not a function', frames: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface ResolvedErrorInterface {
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
     * The message of the error.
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
     * The frames of the stack, innermost first, without the frames of xJet and `node_modules` unless `verbose` is set.
     *
     * @remarks
     * The frames of Node.js itself are left out as well, so the list holds only the files of the project.
     *
     * @example
     * ```ts
     * error.frames; // [ { fn: 'reads', file: '/app/src/a.spec.ts', line: 12, column: 9 } ]
     * ```
     *
     * @since 2.0.0
     */

    frames: Array<FrameInterface>;

    /**
     * The expected value of a failed comparison, as the protocol sent it.
     *
     * @example
     * ```ts
     * error.expected; // '6'
     * ```
     *
     * @since 2.0.0
     */

    expected?: string;

    /**
     * The received value of a failed comparison, as the protocol sent it.
     *
     * @example
     * ```ts
     * error.actual; // '5'
     * ```
     *
     * @since 2.0.0
     */

    actual?: string;

    /**
     * The errors behind this one, each with its own frames.
     *
     * @example
     * ```ts
     * error.causes; // [ { name: 'Error', message: 'ECONNREFUSED', frames: [] } ]
     * ```
     *
     * @since 2.0.0
     */

    causes?: Array<ResolvedErrorInterface>;
}
