/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { BuiltSpecInterface } from '@services/interfaces/transpiler-service.interface';

/**
 * The outcome of one run, which watch mode keeps to decide what the next run needs.
 *
 * @remarks
 * The suites tell which spec a changed file affects, and the failed specs feed the `f` shortcut.
 * A partial run replaces only the entries of the specs that it ran.
 *
 * @example
 * ```ts
 * const result: RunResultInterface = { suites, failed: [ '/project/src/a.spec.ts' ], passed: false };
 * ```
 *
 * @since 2.0.0
 */

export interface RunResultInterface {
    /**
     * The built suites, with the files that each one bundles.
     *
     * @example
     * ```ts
     * const [ suite ] = result.suites;
     * suite.inputs; // [ '/project/src/a.spec.ts', '/project/src/a.ts' ]
     * ```
     *
     * @since 2.0.0
     */

    suites: Array<BuiltSpecInterface>;

    /**
     * The absolute paths of the spec files that failed.
     *
     * @example
     * ```ts
     * result.failed; // [ '/project/src/a.spec.ts' ]
     * ```
     *
     * @since 2.0.0
     */

    failed: Array<string>;

    /**
     * Whether every suite and every coverage threshold passed.
     *
     * @example
     * ```ts
     * result.passed; // false when a suite failed or a threshold was not met
     * ```
     *
     * @since 2.0.0
     */

    passed: boolean;
}

/**
 * The callbacks and the config file that the CLI hands to watch mode.
 *
 * @remarks
 * Watch mode builds and runs nothing itself.
 * It decides which specs to run and calls back into the CLI, which owns the configuration and the run.
 *
 * @example
 * ```ts
 * new WatchModule().start(first, { configFile, config: () => config, run, reload });
 * ```
 *
 * @since 2.0.0
 */

export interface WatchHandlersInterface {
    /**
     * The path of the config file, whose change reloads the configuration.
     *
     * @example
     * ```ts
     * handlers.configFile; // '/project/xJet/config.xjet.ts'
     * ```
     *
     * @since 2.0.0
     */

    configFile: string;

    /**
     * Returns the configuration of the next run, the same object until a reload replaces it.
     *
     * @remarks
     * The `v` shortcut toggles `verbose` on this object, and the next run reads it.
     * Watch mode also reads `files`, `paths`, and `reporter` from it before every run.
     *
     * @example
     * ```ts
     * const { verbose } = handlers.config();
     * verbose; // true after the v shortcut turned it on
     * ```
     *
     * @since 2.0.0
     */

    config(): ConfigInterface;

    /**
     * Builds, runs, and reports a set of specs.
     *
     * @remarks
     * The specs are absolute paths, and the result replaces what watch mode knew about them.
     *
     * @example
     * ```ts
     * await handlers.run([ '/project/src/a.spec.ts' ]); // { suites, failed: [], passed: true }
     * ```
     *
     * @since 2.0.0
     */

    run(specs: Array<string>): Promise<RunResultInterface>;

    /**
     * Loads the config file again and applies the command line over it.
     *
     * @remarks
     * After it settles, {@link WatchHandlersInterface.config} returns the new configuration.
     *
     * @example
     * ```ts
     * await handlers.reload(); // the next config() call returns the edited configuration
     * ```
     *
     * @since 2.0.0
     */

    reload(): Promise<void>;
}
