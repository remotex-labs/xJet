/**
 * One inline snapshot to write, at the place of its call in the sources.
 *
 * @remarks
 * The runner maps the place that the runtime sent through the source map of the bundle before it hands the edit over.
 *
 * @example
 * ```ts
 * const edit: InlineEditInterface = { file: '/app/src/a.spec.ts', line: 3, column: 15, value: '"abc"' };
 * ```
 *
 * @since 2.0.0
 */

export interface InlineEditInterface {
    /**
     * The absolute path of the source file.
     *
     * @example
     * ```ts
     * edit.file; // '/app/src/a.spec.ts'
     * ```
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The line of the call, counted from 1.
     *
     * @example
     * ```ts
     * edit.line; // 3
     * ```
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The column of the call, counted from 1.
     *
     * @example
     * ```ts
     * edit.column; // 15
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
     * edit.value; // '"abc"'
     * ```
     *
     * @since 2.0.0
     */

    value: string;
}
