/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';
import type { DescribeResultType, TestStartInterface } from '@services/interfaces/runner-service.interface';
import type { LogEntryInterface, SuiteResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * The contract of a reporter, which receives the progress of a run.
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
 *         const { passed } = summary.tests;
 *         console.log(`${ passed } passed`); // '12 passed'
 *     }
 * }
 * ```
 *
 * @since 2.0.0
 */

export interface ReporterInterface {
    /**
     * Called once before the first suite, with the spec file of every suite that the run starts.
     *
     * @remarks
     * The sources are absolute paths, so a reporter knows the size of the run before any suite starts.
     * With remote runners, every spec runs once on each runner, so it is listed once for each of them.
     *
     * @example
     * ```ts
     * reporter.start?.([ '/project/src/a.spec.ts' ]); // the run has one spec
     * ```
     *
     * @since 2.0.0
     */

    start?(sources: Array<string>): void;

    /**
     * Called when a suite starts to run.
     *
     * @remarks
     * Suites may run in parallel, so a reporter tells them apart by the source and, in a remote run, the runner.
     *
     * @example
     * ```ts
     * reporter.suiteStart?.('/project/src/a.spec.ts', 'chrome'); // the suite starts on the chrome runner
     * ```
     *
     * @since 2.0.0
     */

    suiteStart?(source: string, runner?: string): void;

    /**
     * Called when a `describe` block starts to run, before its `beforeAll` hooks.
     *
     * @remarks
     * The path lists the names of the blocks around it, outermost first, without its own name.
     *
     * @example
     * ```ts
     * reporter.describeStart?.(source, { path: [], name: 'parser' }); // the block parser starts
     * ```
     *
     * @since 2.0.0
     */

    describeStart?(source: string, describe: Omit<DescribeResultType, 'duration'>, runner?: string): void;

    /**
     * Called when a `describe` block ends, after its `afterAll` hooks, with its duration.
     *
     * @remarks
     * An inner block ends before its parent, and an `afterAll` error of the block reaches {@link ReporterInterface.suiteEnd}.
     *
     * @example
     * ```ts
     * reporter.describeEnd?.(source, { path: [], name: 'parser', duration: 9.1 }); // parser took 9.1 ms
     * ```
     *
     * @since 2.0.0
     */

    describeEnd?(source: string, describe: DescribeResultType, runner?: string): void;

    /**
     * Called when a test of a suite starts, before its hooks and its logs.
     *
     * @remarks
     * The test holds the names of the `describe` blocks around it, outermost first, its name, and its location.
     * A test that will not run, such as `test.todo`, starts too, with its `status` set.
     *
     * @example
     * ```ts
     * reporter.testStart?.(source, { path: [ 'parser' ], name: 'reads 1' }); // the test parser › reads 1 starts
     * ```
     *
     * @since 2.0.0
     */

    testStart?(source: string, test: TestStartInterface, runner?: string): void;

    /**
     * Called when a test ends, with its result.
     *
     * @remarks
     * The result holds the status, the duration, the location, and the errors mapped to the sources.
     *
     * @example
     * ```ts
     * reporter.testEnd?.(source, test); // test holds the status, such as 'passed'
     * ```
     *
     * @since 2.0.0
     */

    testEnd?(source: string, test: TestResultInterface, runner?: string): void;

    /**
     * Called for each line that a suite logs at or above the configured level.
     *
     * @remarks
     * The runner applies `logLevel` before the call, so a reporter prints every entry that it receives.
     * The suite result also carries the same entries in its `logs`.
     *
     * @example
     * ```ts
     * reporter.log?.(source, entry); // entry holds the level, such as 'warn', and the message
     * ```
     *
     * @since 2.0.0
     */

    log?(source: string, entry: LogEntryInterface, runner?: string): void;

    /**
     * Called when a suite ends, with its tests, its errors, and its logs.
     *
     * @remarks
     * The result also names the source and the runner, so it matches the earlier `suiteStart` call.
     *
     * @example
     * ```ts
     * reporter.suiteEnd?.(result); // result holds failed, true when a test failed or the suite has errors
     * ```
     *
     * @since 2.0.0
     */

    suiteEnd?(result: SuiteResultInterface): void;

    /**
     * Called once after the last suite, with the summary of the run.
     *
     * @remarks
     * It may return a promise, and the CLI waits for it before it decides the exit code.
     *
     * @example
     * ```ts
     * await reporter.end?.(summary); // the report is printed or written
     * ```
     *
     * @since 2.0.0
     */

    end?(summary: SummaryInterface): void | Promise<void>;
}

/**
 * The constructor of a reporter module's default export.
 *
 * @remarks
 * The built-in reporters and a custom one share this shape, so the reports module creates them the same way.
 *
 * @example
 * ```ts
 * const Reporter: ReporterConstructorType = JsonReporter;
 * new Reporter(config); // a JsonReporter
 * ```
 *
 * @since 2.0.0
 */

export type ReporterConstructorType = new (config: ConfigInterface) => ReporterInterface;
