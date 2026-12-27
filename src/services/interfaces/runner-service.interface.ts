/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageFileInterface } from '@components/interfaces/protocol-component.interface';
import type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';

/**
 * The result of a test.
 *
 * @example
 * ```ts
 * const status: TestStatusType = 'passed';
 * ```
 *
 * @since 2.0.0
 */

export type TestStatusType = 'passed' | 'failed' | 'skipped' | 'todo';

/**
 * The level of a log entry, from the console method that wrote it.
 *
 * @remarks
 * `console.log` writes at `info`, the same level as `console.info`.
 *
 * @example
 * ```ts
 * const level: LogLevelType = 'warn';
 * ```
 *
 * @since 2.0.0
 */

export type LogLevelType = 'debug' | 'info' | 'warn' | 'error';

/**
 * One finished test.
 *
 * @remarks
 * The runner builds it from the `start` and `end` events of the test,
 * with the errors and the location mapped to the sources.
 *
 * @example
 * ```ts
 * const test: TestResultInterface = { path: [ 'parser' ], name: 'reads', status: 'passed', duration: 1.2, errors: [] };
 * ```
 *
 * @since 2.0.0
 */

export interface TestResultInterface {
    /**
     * The names of the `describe` blocks around the test, outermost first.
     *
     * @example
     * ```ts
     * test.path; // [ 'parser', 'numbers' ]
     * ```
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * The name of the test.
     *
     * @example
     * ```ts
     * test.name; // 'reads'
     * ```
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The result of the test.
     *
     * @example
     * ```ts
     * test.status; // 'failed'
     * ```
     *
     * @since 2.0.0
     */

    status: TestStatusType;

    /**
     * How long the test ran, in milliseconds.
     *
     * @example
     * ```ts
     * test.duration; // 1.2
     * ```
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The errors that failed the test, mapped to the sources.
     *
     * @example
     * ```ts
     * test.errors; // [ { name: 'Error', message: 'expected 2', frames: [ ... ] } ]
     * ```
     *
     * @since 2.0.0
     */

    errors: Array<ResolvedErrorInterface>;

    /**
     * Where the test is declared in the sources, absent when unknown.
     *
     * @example
     * ```ts
     * test.location; // { fn: '', file: '/app/src/a.spec.ts', line: 12, column: 5 }
     * ```
     *
     * @since 2.0.0
     */

    location?: FrameInterface;
}

/**
 * A test that starts.
 *
 * @remarks
 * The runner sends it as soon as the suite enters the test, before any of its logs,
 * so a reporter can show the test as running.
 * A test that will not run, such as `test.todo` or `test.skip`, starts too, with its `status` set.
 *
 * @example
 * ```ts
 * const test: TestStartInterface = { path: [ 'parser' ], name: 'reads' };
 * ```
 *
 * @since 2.0.0
 */

export interface TestStartInterface extends Pick<TestResultInterface, 'path' | 'name' | 'location'> {
    /**
     * Why the test will not run, absent for a test that runs.
     *
     * @example
     * ```ts
     * test.status; // 'todo' for test.todo('reads')
     * ```
     *
     * @since 2.0.0
     */

    status?: 'skipped' | 'todo';
}

/**
 * One finished `describe` block.
 *
 * @remarks
 * The duration covers the block's hooks and every test inside it, so it shows which block is slow.
 * The errors of its `afterAll` hooks belong to the suite, in {@link SuiteResultInterface.errors}.
 *
 * @example
 * ```ts
 * const describe: DescribeResultType = { path: [], name: 'parser', duration: 12.5 };
 * ```
 *
 * @since 2.0.0
 */

export type DescribeResultType = Pick<TestResultInterface, 'path' | 'name' | 'duration' | 'location'>;

/**
 * One console call of a spec.
 *
 * @remarks
 * The runner keeps only the calls at or above the `logLevel` of the run.
 *
 * @example
 * ```ts
 * const entry: LogEntryInterface = { level: 'info', message: 'ready', path: [ 'parser', 'reads' ] };
 * ```
 *
 * @since 2.0.0
 */

export interface LogEntryInterface {
    /**
     * The level of the call.
     *
     * @example
     * ```ts
     * entry.level; // 'warn'
     * ```
     *
     * @since 2.0.0
     */

    level: LogLevelType;

    /**
     * The formatted message.
     *
     * @example
     * ```ts
     * entry.message; // 'ready 3'
     * ```
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The names of the test or `describe` that was running, empty outside any.
     *
     * @example
     * ```ts
     * entry.path; // [ 'parser', 'reads' ]
     * ```
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * Where the call is in the sources, absent when unknown.
     *
     * @example
     * ```ts
     * entry.location; // { fn: 'reads', file: '/app/src/a.spec.ts', line: 14, column: 9 }
     * ```
     *
     * @since 2.0.0
     */

    location?: FrameInterface;
}

/**
 * One finished suite.
 *
 * @remarks
 * A spec runs once locally, or once on each remote runner, and every run gives a result of its own.
 *
 * @example
 * ```ts
 * const result: SuiteResultInterface = { source, tests: [], errors: [], logs: [], duration: 40, failed: false };
 * ```
 *
 * @since 2.0.0
 */

export interface SuiteResultInterface {
    /**
     * The absolute path of the spec.
     *
     * @example
     * ```ts
     * result.source; // '/app/src/a.spec.ts'
     * ```
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The name of the remote runner that ran it, absent for a local worker.
     *
     * @example
     * ```ts
     * result.runner; // 'sandbox'
     * ```
     *
     * @since 2.0.0
     */

    runner?: string;

    /**
     * Every test that ran or was skipped, in the order that they ended.
     *
     * @example
     * ```ts
     * result.tests; // [ { path: [ 'parser' ], name: 'reads', status: 'passed', ... } ]
     * ```
     *
     * @since 2.0.0
     */

    tests: Array<TestResultInterface>;

    /**
     * Every `describe` block that ran, in the order that they ended, so an inner block comes before its parent.
     *
     * @example
     * ```ts
     * result.describes; // [ { path: [ 'parser' ], name: 'numbers', duration: 4.2 }, { path: [], name: 'parser', duration: 9.1 } ]
     * ```
     *
     * @since 2.0.0
     */

    describes: Array<DescribeResultType>;

    /**
     * The errors outside any test, such as a spec that does not build or an `afterAll` that throws.
     *
     * @example
     * ```ts
     * result.errors; // [ { name: 'BuildError', message: 'src/a.spec.ts:3:7 Expected ")"', frames: [] } ]
     * ```
     *
     * @since 2.0.0
     */

    errors: Array<ResolvedErrorInterface>;

    /**
     * The console calls of the spec at or above the log level.
     *
     * @example
     * ```ts
     * result.logs; // [ { level: 'info', message: 'ready', path: [] } ]
     * ```
     *
     * @since 2.0.0
     */

    logs: Array<LogEntryInterface>;

    /**
     * How long the suite ran, in milliseconds.
     *
     * @example
     * ```ts
     * result.duration; // 40
     * ```
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * Whether a test failed or the suite has errors of its own.
     *
     * @example
     * ```ts
     * result.failed; // false
     * ```
     *
     * @since 2.0.0
     */

    failed: boolean;
}

/**
 * The totals of a whole run.
 *
 * @remarks
 * {@link RunnerService} gives it back from `run`, and the reporters print it at the end.
 *
 * @example
 * ```ts
 * const { tests, failedSuites, bailed } = await runner.run(specs);
 * ```
 *
 * @since 2.0.0
 */

export interface SummaryInterface {
    /**
     * Every suite, in the order that they ended.
     *
     * @example
     * ```ts
     * summary.suites; // [ { source: '/app/src/a.spec.ts', failed: false, ... } ]
     * ```
     *
     * @since 2.0.0
     */

    suites: Array<SuiteResultInterface>;

    /**
     * How many tests ended with each result.
     *
     * @example
     * ```ts
     * summary.tests; // { passed: 12, failed: 1, skipped: 0, todo: 2 }
     * ```
     *
     * @since 2.0.0
     */

    tests: Record<TestStatusType, number>;

    /**
     * How many suites failed.
     *
     * @example
     * ```ts
     * summary.failedSuites; // 1
     * ```
     *
     * @since 2.0.0
     */

    failedSuites: number;

    /**
     * How long the run took, in milliseconds.
     *
     * @example
     * ```ts
     * summary.duration; // 812
     * ```
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The seed that ordered the tests, set when `randomize` is on.
     *
     * @example
     * ```ts
     * summary.seed; // 1234567, or undefined without randomize
     * ```
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Whether `bail` stopped the run early.
     *
     * @example
     * ```ts
     * summary.bailed; // true after a failed suite with bail
     * ```
     *
     * @since 2.0.0
     */

    bailed: boolean;

    /**
     * How many snapshots the run wrote, new ones and inline ones, and how many existing ones `-u` rewrote.
     *
     * @remarks
     * `obsolete` counts the stored snapshots that no test checked, and `removed` the ones that `-u` deleted instead.
     *
     * @example
     * ```ts
     * summary.snapshots; // { written: 2, updated: 1, obsolete: 1, removed: 0 }
     * ```
     *
     * @since 2.0.0
     */

    snapshots: { written: number; updated: number; obsolete: number; removed: number };
}

/**
 * What the runner tells its subscribers, such as the reporters, while it runs.
 *
 * @remarks
 * A run sends `start` once, then for each suite `suiteStart`, its describe blocks, tests, logs, and coverage, and `suiteEnd` last.
 * Every event of a suite that ran on a remote runner names that runner.
 *
 * @example
 * ```ts
 * runner.subscribe(({ kind }) => console.log(kind)); // 'start', 'suiteStart', 'testStart', 'testEnd', ...
 * ```
 *
 * @since 2.0.0
 */

export type RunnerEventType =
    | { kind: 'start'; sources: Array<string> }
    | { kind: 'suiteStart'; source: string; runner?: string }
    | { kind: 'describeStart'; source: string; describe: Omit<DescribeResultType, 'duration'>; runner?: string }
    | { kind: 'describeEnd'; source: string; describe: DescribeResultType; runner?: string }
    | { kind: 'testStart'; source: string; test: TestStartInterface; runner?: string }
    | { kind: 'testEnd'; source: string; test: TestResultInterface; runner?: string }
    | { kind: 'log'; source: string; entry: LogEntryInterface; runner?: string }
    | { kind: 'coverage'; source: string; files: Array<CoverageFileInterface>; runner?: string }
    | { kind: 'suiteEnd'; result: SuiteResultInterface };
