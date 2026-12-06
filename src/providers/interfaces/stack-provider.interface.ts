/**
 * A stack frame that points at a source file.
 *
 * @since 2.0.0
 */

export interface FrameInterface {
    /**
     * The function name, empty for anonymous code.
     *
     * @since 2.0.0
     */

    fn: string;

    /**
     * The absolute path of the file, or a `node:` specifier.
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The 1-based line.
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The 1-based column.
     *
     * @since 2.0.0
     */

    column: number;
}

/**
 * An error whose stack points at the sources.
 *
 * @since 2.0.0
 */

export interface ResolvedErrorInterface {
    /**
     * The error name, such as `AssertionError`.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The message, colors included.
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The frames, innermost first, without xJet and Node.js frames unless verbose.
     *
     * @since 2.0.0
     */

    frames: Array<FrameInterface>;
}
