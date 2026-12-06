/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';
import type { LogEntryInterface, SuiteResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Receives the progress of a run.
 *
 * @remarks
 * Every method is optional, so a custom reporter implements only what it needs.
 * In a remote run, the suite methods also receive the name of the runner, since the same spec runs on every runner.
 * A reporter module default-exports a class whose constructor takes the configuration.
 *
 * @example
 * ```ts
 * export default class CountReporter implements ReporterInterface {
 *     end(summary: SummaryInterface): void {
 *         console.log(`${ summary.tests.passed } passed`);
 *     }
 * }
 * ```
 *
 * @since 2.0.0
 */

export interface ReporterInterface {
    /**
     * Called once before the first suite, with the spec files of the run.
     *
     * @since 2.0.0
     */

    start?(sources: Array<string>): void;

    /**
     * Called when a suite starts to run.
     *
     * @since 2.0.0
     */

    suiteStart?(source: string, runner?: string): void;

    /**
     * Called when a test of a suite starts.
     *
     * @since 2.0.0
     */

    testStart?(source: string, path: Array<string>, name: string, runner?: string): void;

    /**
     * Called when a test ends.
     *
     * @since 2.0.0
     */

    testEnd?(source: string, test: TestResultInterface, runner?: string): void;

    /**
     * Called for each line that a suite logs at or above the configured level.
     *
     * @since 2.0.0
     */

    log?(source: string, entry: LogEntryInterface, runner?: string): void;

    /**
     * Called when a suite ends.
     *
     * @since 2.0.0
     */

    suiteEnd?(result: SuiteResultInterface): void;

    /**
     * Called once after the last suite.
     *
     * @since 2.0.0
     */

    end?(summary: SummaryInterface): void | Promise<void>;
}

/**
 * The constructor of a reporter module's default export.
 *
 * @since 2.0.0
 */

export type ReporterConstructorType = new (config: ConfigInterface) => ReporterInterface;
