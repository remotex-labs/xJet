/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { LogLevelType, TestStatusType } from '@interfaces/events.interface';
import type { CoverageCountsInterface } from '@coverage/services/interfaces/collector-service.interface';
import type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';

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
     * The name of the remote runner that ran the suite, `undefined` for a local run.
     *
     * @since 2.0.0
     */

    runner?: string;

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
 * An event of a run, which {@link RunnerService} emits in order.
 *
 * @remarks
 * - `start` - before the first suite, with every spec file of the run.
 * - `suiteStart` - a suite starts.
 * - `testStart` - a test of a suite starts.
 * - `testEnd` - a test ends, with its result.
 * - `log` - a suite logged a line at or above the configured level.
 * - `coverage` - a suite ended with the coverage counters of the files it loaded, from a local worker or a remote runner.
 * - `suiteEnd` - a suite ends, with its result.
 *
 * In a remote run, every suite event carries the name of its runner.
 *
 * @since 2.0.0
 */

export type RunnerEventType =
    | { kind: 'start'; sources: Array<string> }
    | { kind: 'suiteStart'; source: string; runner?: string }
    | { kind: 'testStart'; source: string; path: Array<string>; name: string; runner?: string }
    | { kind: 'testEnd'; source: string; test: TestResultInterface; runner?: string }
    | { kind: 'log'; source: string; entry: LogEntryInterface; runner?: string }
    | { kind: 'coverage'; source: string; files: Record<string, CoverageCountsInterface>; runner?: string }
    | { kind: 'suiteEnd'; result: SuiteResultInterface };
