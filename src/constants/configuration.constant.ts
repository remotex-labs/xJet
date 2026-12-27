/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { xJetConfig } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { availableParallelism } from 'os';

/**
 * The configuration of a run before the config file and the command line change it.
 *
 * @remarks
 * It is written as a config file is, so it goes through the same checks and compiling.
 * `parallel` leaves one core to the main process,
 * and it is a getter, so importing this file reads nothing from the system.
 *
 * @example
 * ```ts
 * DefaultConfiguration.timeout; // 5000
 * ```
 *
 * @since 2.0.0
 */

export const DefaultConfiguration = {
    files: [ '**/*.test.ts', '**/*.spec.ts' ],
    reporter: 'default',
    logLevel: 'info',
    timeout: 5000,
    get parallel(): number {
        return Math.max(1, availableParallelism() - 1);
    },
    bail: false,
    watch: false,
    verbose: false,
    noStackTrace: false,
    randomize: false,
    clearMocks: false,
    resetMocks: false,
    restoreMocks: false,
    coverage: false,
    coverageReporters: [ 'text' ],
    coverageDirectory: 'coverage',
    coverageAll: false,
    coverageInclude: [ '**' ],
    coverageExclude: [],
    build: {
        platform: 'node',
        packages: 'bundle',
        target: [ `node${ process.versions.node }` ]
    }
} satisfies xJetConfig;
