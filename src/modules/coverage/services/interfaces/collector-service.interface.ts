/**
 * Where each counter of an instrumented file sits in the source, as `[ line, column ]`, both from 1.
 *
 * @since 2.0.0
 */

export interface CoverageMetaInterface {
    /**
     * The start of each statement.
     *
     * @since 2.0.0
     */

    s: Array<[ number, number ]>;

    /**
     * The name and the start of each function.
     *
     * @since 2.0.0
     */

    f: Array<[ string, number, number ]>;

    /**
     * The start of each branch arm: both sides of an `if`, a `? :`, or a `&&`, `||`, and `??`, and each `case`.
     *
     * @since 2.0.0
     */

    b: Array<[ number, number ]>;
}

/**
 * The counters of one instrumented file after a suite ran, with where each counter sits.
 *
 * @since 2.0.0
 */

export interface CoverageCountsInterface {
    /**
     * The positions of the counters.
     *
     * @since 2.0.0
     */

    m: CoverageMetaInterface;

    /**
     * How often each statement, function, and branch arm ran, in the order of {@link CoverageCountsInterface.m}.
     *
     * @since 2.0.0
     */

    s: Array<number>;
    f: Array<number>;
    b: Array<number>;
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
