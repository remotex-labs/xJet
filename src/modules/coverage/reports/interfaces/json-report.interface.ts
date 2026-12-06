/**
 * A position in an Istanbul location: a 1-based line and a 0-based column.
 *
 * @since 2.0.0
 */

export interface IstanbulPositionInterface {
    /**
     * The 1-based line.
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The 0-based column.
     *
     * @since 2.0.0
     */

    column: number;
}

/**
 * A span of a source file in an Istanbul report.
 *
 * @since 2.0.0
 */

export interface IstanbulLocationInterface {
    /**
     * Where the span starts.
     *
     * @since 2.0.0
     */

    start: IstanbulPositionInterface;

    /**
     * Where the span ends.
     *
     * @since 2.0.0
     */

    end: IstanbulPositionInterface;
}

/**
 * A function in an Istanbul report.
 *
 * @since 2.0.0
 */

export interface IstanbulFunctionInterface {
    /**
     * The function name.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The span of the declaration.
     *
     * @since 2.0.0
     */

    decl: IstanbulLocationInterface;

    /**
     * The span of the function.
     *
     * @since 2.0.0
     */

    loc: IstanbulLocationInterface;

    /**
     * The line of the declaration.
     *
     * @since 2.0.0
     */

    line: number;
}

/**
 * A branch in an Istanbul report.
 *
 * @since 2.0.0
 */

export interface IstanbulBranchInterface {
    /**
     * The span of the branch.
     *
     * @since 2.0.0
     */

    loc: IstanbulLocationInterface;

    /**
     * The kind of branch, always `branch` for V8 block coverage.
     *
     * @since 2.0.0
     */

    type: 'branch';

    /**
     * The span of each arm; V8 reports one arm per block.
     *
     * @since 2.0.0
     */

    locations: Array<IstanbulLocationInterface>;

    /**
     * The line of the branch.
     *
     * @since 2.0.0
     */

    line: number;
}

/**
 * The coverage of one file in `coverage-final.json`, the Istanbul format that Jest writes and IDEs import.
 *
 * @remarks
 * The maps hold the shape of the file by id, and `s`, `f`, and `b` hold the hit counts by the same ids.
 *
 * @since 2.0.0
 */

export interface IstanbulFileCoverageInterface {
    /**
     * The absolute path of the file.
     *
     * @since 2.0.0
     */

    path: string;

    /**
     * The statements by id, one per executable line.
     *
     * @since 2.0.0
     */

    statementMap: Record<string, IstanbulLocationInterface>;

    /**
     * The functions by id.
     *
     * @since 2.0.0
     */

    fnMap: Record<string, IstanbulFunctionInterface>;

    /**
     * The branches by id.
     *
     * @since 2.0.0
     */

    branchMap: Record<string, IstanbulBranchInterface>;

    /**
     * The hit count of each statement.
     *
     * @since 2.0.0
     */

    s: Record<string, number>;

    /**
     * The hit count of each function.
     *
     * @since 2.0.0
     */

    f: Record<string, number>;

    /**
     * The hit counts of each branch, one per arm.
     *
     * @since 2.0.0
     */

    b: Record<string, Array<number>>;
}
