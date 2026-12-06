/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FrameInterface, ResolvedErrorInterface } from '@host/stack';
import type { ConfigInterface } from '@config/interfaces/config.interface';
import type { LogLevelType, TestStatusType } from '@events/interfaces/events.interface';

/**
 * The result of one test.
 *
 * @since 2.0.0
 */

export interface TestResultInterface {
    /**
     * The names of the describes around the test, outermost first.
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * The test name.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * How the test ended.
     *
     * @since 2.0.0
     */

    status: TestStatusType;

    /**
     * The run time in milliseconds.
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * Why the test failed, empty when it passed.
     *
     * @since 2.0.0
     */

    errors: Array<ResolvedErrorInterface>;

    /**
     * Where the test is declared in its source.
     *
     * @since 2.0.0
     */

    location?: FrameInterface;
}

/**
 * A line that a suite logged.
 *
 * @since 2.0.0
 */

export interface LogEntryInterface {
    /**
     * The level of the line.
     *
     * @since 2.0.0
     */

    level: LogLevelType;

    /**
     * The formatted text.
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The full name of the test or describe that logged it, empty at the top level.
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * Where the line was logged in the source.
     *
     * @since 2.0.0
     */

    location?: FrameInterface;
}

/**
 * The result of one spec file.
 *
 * @since 2.0.0
 */

export interface SuiteResultInterface {
    /**
     * The absolute path of the spec file.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The tests, in the order they ran.
     *
     * @since 2.0.0
     */

    tests: Array<TestResultInterface>;

    /**
     * Errors outside any test: build errors, script errors, failing `afterAll` hooks, and crashes.
     *
     * @since 2.0.0
     */

    errors: Array<ResolvedErrorInterface>;

    /**
     * The lines that the suite logged.
     *
     * @since 2.0.0
     */

    logs: Array<LogEntryInterface>;

    /**
     * The run time in milliseconds, the build excluded.
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * Whether a test failed or the suite has errors.
     *
     * @since 2.0.0
     */

    failed: boolean;
}

/**
 * The counts of a whole run.
 *
 * @since 2.0.0
 */

export interface SummaryInterface {
    /**
     * Every suite result.
     *
     * @since 2.0.0
     */

    suites: Array<SuiteResultInterface>;

    /**
     * The test count per status.
     *
     * @since 2.0.0
     */

    tests: Record<TestStatusType, number>;

    /**
     * The number of suites that failed.
     *
     * @since 2.0.0
     */

    failedSuites: number;

    /**
     * The wall time of the run in milliseconds.
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The seed of the shuffle, when the order was randomized.
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Whether the run stopped early because of `bail`.
     *
     * @since 2.0.0
     */

    bailed: boolean;
}

/**
 * Receives the progress of a run.
 *
 * @remarks
 * Every method is optional, so a custom reporter implements only what it needs.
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

    suiteStart?(source: string): void;

    /**
     * Called when a test of a suite starts.
     *
     * @since 2.0.0
     */

    testStart?(source: string, path: Array<string>, name: string): void;

    /**
     * Called when a test ends.
     *
     * @since 2.0.0
     */

    testEnd?(source: string, test: TestResultInterface): void;

    /**
     * Called for each line that a suite logs at or above the configured level.
     *
     * @since 2.0.0
     */

    log?(source: string, entry: LogEntryInterface): void;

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
