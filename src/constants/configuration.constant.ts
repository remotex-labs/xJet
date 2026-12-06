/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';

/**
 * Imports
 */

import { availableParallelism } from 'node:os';

/**
 * The configuration of a run without a config file or flags.
 *
 * @remarks
 * `parallel` leaves one core for the host process, which builds the suites and draws the report.
 *
 * @since 1.0.0
 */

export const DefaultConfiguration: ConfigInterface = {
    files: [ '**/*.test.ts', '**/*.spec.ts' ],
    exclude: [ /(^|\/)node_modules(\/|$)/, /(^|\/)\.git(\/|$)/ ],
    suites: [],
    filter: [],
    exact: [],
    timeout: 5000,
    parallel: Math.max(1, availableParallelism() - 1),
    bail: false,
    watch: false,
    randomize: false,
    reporter: 'default',
    logLevel: 'info',
    verbose: false,
    clearMocks: false,
    resetMocks: false,
    restoreMocks: false,
    coverage: {
        enabled: false,
        include: [ '**' ],
        exclude: [ '**/*.spec.ts', '**/*.test.ts', /(^|\/)node_modules\// ],
        reporters: [ 'clover', 'json', 'lcov', 'text' ],
        directory: 'coverage'
    },
    build: {
        platform: 'node',
        packages: 'bundle',
        target: [ `node${ process.versions.node }` ]
    }
};
