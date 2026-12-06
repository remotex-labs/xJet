/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BuiltSuiteInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * The outcome of one run, which watch mode keeps to decide what the next run needs.
 *
 * @since 2.0.0
 */

export interface RunResultInterface {
    /**
     * The built suites, with the files that each one bundles.
     *
     * @since 2.0.0
     */

    suites: Array<BuiltSuiteInterface>;

    /**
     * The spec files that failed.
     *
     * @since 2.0.0
     */

    failed: Array<string>;

    /**
     * Whether every suite and every coverage threshold passed.
     *
     * @since 2.0.0
     */

    passed: boolean;
}

/**
 * What watch mode calls to work, handed over by the CLI.
 *
 * @since 2.0.0
 */

export interface WatchHandlersInterface {
    /**
     * The path of the config file, which reloads the configuration when it changes.
     *
     * @since 2.0.0
     */

    configFile: string;

    /**
     * Builds, runs, and reports a set of specs.
     *
     * @since 2.0.0
     */

    run(specs: Array<string>): Promise<RunResultInterface>;

    /**
     * Loads the config file again and applies the command line over it.
     *
     * @since 2.0.0
     */

    reload(): Promise<void>;
}
