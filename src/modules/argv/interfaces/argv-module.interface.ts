/**
 * The fields that yargs adds to every parse result.
 *
 * @since 2.0.0
 */

export interface BaseArgumentsInterface {
    /**
     * The positional arguments.
     *
     * @since 2.0.0
     */

    _: Array<string | number>;

    /**
     * The name of the script.
     *
     * @since 2.0.0
     */

    $0: string;

    /**
     * Any other option, such as an alias.
     *
     * @since 2.0.0
     */

    [argName: string]: unknown;
}

/**
 * The parsed command line of xJet.
 *
 * @remarks
 * Every option except `config` is absent unless it was typed.
 *
 * @since 2.0.0
 */

export interface ArgumentsInterface extends BaseArgumentsInterface {
    /**
     * Paths and globs given as positional arguments; they join `suites`.
     *
     * @since 2.0.0
     */

    paths?: Array<string>;
    config: string;
    files?: Array<string>;
    suites?: Array<string>;
    filter?: Array<string>;
    exact?: Array<string>;
    reporter?: string;
    outputFile?: string;
    logLevel?: 'silent' | 'error' | 'warn' | 'info' | 'debug';
    timeout?: number;
    parallel?: number;
    bail?: boolean;
    watch?: boolean;
    verbose?: boolean;
    coverage?: boolean;
    coverageDirectory?: string;
    coverageReporters?: Array<string>;
    collectCoverageFrom?: Array<string>;
    coveragePathIgnorePatterns?: Array<string>;
    coverageThreshold?: Record<string, Record<string, number>>;
    randomize?: boolean;
    seed?: number;
    clearMocks?: boolean;
    resetMocks?: boolean;
    restoreMocks?: boolean;
}
