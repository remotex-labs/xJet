/**
 * A V8 coverage range: a span of the script and how often it ran.
 *
 * @since 2.0.0
 */

export interface RangeInterface {
    /**
     * The offset where the range starts in the script.
     *
     * @since 2.0.0
     */

    startOffset: number;

    /**
     * The offset where the range ends in the script, exclusive.
     *
     * @since 2.0.0
     */

    endOffset: number;

    /**
     * How often the code in the range ran.
     *
     * @since 2.0.0
     */

    count: number;
}

/**
 * The V8 coverage of one function.
 *
 * @since 2.0.0
 */

export interface FunctionCoverageInterface {
    /**
     * The function name, empty for the script itself and for anonymous functions.
     *
     * @since 2.0.0
     */

    functionName: string;

    /**
     * The body of the function first, then the blocks that ran a different number of times.
     *
     * @since 2.0.0
     */

    ranges: Array<RangeInterface>;

    /**
     * Whether V8 reported the blocks inside the function, not only its body.
     *
     * @since 2.0.0
     */

    isBlockCoverage: boolean;
}

/**
 * A counted function or branch at a position of its source.
 *
 * @since 2.0.0
 */

export interface CountedPositionInterface {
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

    /**
     * How often it ran, over every suite.
     *
     * @since 2.0.0
     */

    count: number;
}

/**
 * A counted function.
 *
 * @since 2.0.0
 */

export interface CountedFunctionInterface extends CountedPositionInterface {
    /**
     * The function name, `(anonymous)` when it has none.
     *
     * @since 2.0.0
     */

    name: string;
}

/**
 * The coverage of one source file, merged over every suite that bundled it.
 *
 * @since 2.0.0
 */

export interface FileCoverageInterface {
    /**
     * The absolute path of the source file.
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The hit count of each executable line, keyed by its 1-based number.
     *
     * @since 2.0.0
     */

    lines: Map<number, number>;

    /**
     * The functions, keyed by `line:column`.
     *
     * @since 2.0.0
     */

    functions: Map<string, CountedFunctionInterface>;

    /**
     * The branches, keyed by `line:column`.
     *
     * @since 2.0.0
     */

    branches: Map<string, CountedPositionInterface>;
}

/**
 * Covered and total counts of one metric.
 *
 * @since 2.0.0
 */

export interface MetricInterface {
    /**
     * The items that ran at least once.
     *
     * @since 2.0.0
     */

    covered: number;

    /**
     * Every item.
     *
     * @since 2.0.0
     */

    total: number;
}

/**
 * The metrics of a file or of the whole run.
 *
 * @remarks
 * Coverage is counted per line, so a statement is a line and `statements` equals `lines`;
 * it is kept for the reports and thresholds that name it, as Jest's do.
 *
 * @since 2.0.0
 */

export interface MetricsInterface {
    /**
     * The executable lines.
     *
     * @since 2.0.0
     */

    lines: MetricInterface;

    /**
     * The statements, one per executable line.
     *
     * @since 2.0.0
     */

    statements: MetricInterface;

    /**
     * The functions.
     *
     * @since 2.0.0
     */

    functions: MetricInterface;

    /**
     * The branches.
     *
     * @since 2.0.0
     */

    branches: MetricInterface;
}
