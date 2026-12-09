/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageCountsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * The result of one test.
 *
 * @since 2.0.0
 */

export type TestStatusType = 'passed' | 'failed' | 'skipped' | 'todo';

/**
 * The level of a log line, from the most to the least severe.
 *
 * @since 2.0.0
 */

export type LogLevelType = 'error' | 'warn' | 'info' | 'debug';

/**
 * A position in the generated suite script, which the host maps back to the source.
 *
 * @since 2.0.0
 */

export interface LocationInterface {
    /**
     * The 1-based line in the generated script.
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The 1-based column in the generated script.
     *
     * @since 2.0.0
     */

    column: number;
}

/**
 * An error, flattened so it survives `postMessage`.
 *
 * @remarks
 * The stack still points into the generated suite script, and the host maps it to the source.
 *
 * @since 2.0.0
 */

export interface ErrorPayloadInterface {
    /**
     * The error name, such as `TypeError` or `xJetExpectError`.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The error message.
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The raw stack, when the thrown value had one.
     *
     * @since 2.0.0
     */

    stack?: string;
}

/**
 * Sent when a test starts running, so a live reporter can show it.
 *
 * @since 2.0.0
 */

export interface TestStartEventInterface {
    kind: 'start';

    /**
     * The names of the enclosing describes, outermost first.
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
}

/**
 * Sent when a test finishes, is skipped, or is a todo.
 *
 * @since 2.0.0
 */

export interface TestEndEventInterface {
    kind: 'test';

    /**
     * The names of the enclosing describes, outermost first.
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
     * The result of the test.
     *
     * @since 2.0.0
     */

    status: TestStatusType;

    /**
     * The milliseconds the test and its `beforeEach` and `afterEach` hooks took.
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * The errors that failed the test, empty unless the status is `failed`.
     *
     * @since 2.0.0
     */

    errors: Array<ErrorPayloadInterface>;

    /**
     * Where the test was declared.
     *
     * @since 2.0.0
     */

    location?: LocationInterface;
}

/**
 * Sent when a `beforeAll` or `afterAll` hook of a describe fails.
 *
 * @since 2.0.0
 */

export interface DescribeErrorEventInterface {
    kind: 'describe';

    /**
     * The names of the describe and its parents, outermost first.
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * The hook errors.
     *
     * @since 2.0.0
     */

    errors: Array<ErrorPayloadInterface>;
}

/**
 * Sent for every `console` call and every `xJet.log` call in the suite.
 *
 * @since 2.0.0
 */

export interface LogEventInterface {
    kind: 'log';

    /**
     * The log level.
     *
     * @since 2.0.0
     */

    level: LogLevelType;

    /**
     * The arguments, formatted into one string.
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The describes and the test that were running, or an empty array at the top level.
     *
     * @since 2.0.0
     */

    path: Array<string>;

    /**
     * Where the log call was made.
     *
     * @since 2.0.0
     */

    location?: LocationInterface;
}

/**
 * Sent last, when the suite has finished.
 *
 * @since 2.0.0
 */

export interface SuiteEndEventInterface {
    kind: 'done';

    /**
     * The milliseconds the suite took, collection included.
     *
     * @since 2.0.0
     */

    duration: number;

    /**
     * Errors outside any test, such as a throw while collecting or an uncaught error between tests.
     *
     * @since 2.0.0
     */

    errors: Array<ErrorPayloadInterface>;

    /**
     * The coverage counters of each instrumented file the suite loaded, by path, when coverage is on.
     *
     * @since 2.0.0
     */

    coverage?: Record<string, CoverageCountsInterface>;
}

/**
 * Every event that a worker sends to the host.
 *
 * @since 2.0.0
 */

export type WorkerEventType =
    | TestStartEventInterface
    | TestEndEventInterface
    | DescribeErrorEventInterface
    | LogEventInterface
    | SuiteEndEventInterface;

/**
 * The settings that the host passes to each worker.
 *
 * @since 2.0.0
 */

export interface WorkerOptionsInterface {
    /**
     * The absolute path of the generated suite script.
     *
     * @since 2.0.0
     */

    script: string;

    /**
     * The absolute path of the spec file, used for `__filename`, `__dirname`, and `require`.
     *
     * @since 2.0.0
     */

    source: string;

    /**
     * The default timeout of tests and hooks, in milliseconds.
     *
     * @since 2.0.0
     */

    timeout: number;

    /**
     * Whether to stop the suite after its first failed test.
     *
     * @since 2.0.0
     */

    bail: boolean;

    /**
     * The regular expressions that a test's full name must match, if any.
     *
     * @since 2.0.0
     */

    filter: Array<string>;

    /**
     * Exact name paths to run, compared literally.
     *
     * @since 2.0.0
     */

    exact: Array<Array<string>>;

    /**
     * The lines that run before the spec in the same script, such as the remote runtime, `0` in a worker.
     *
     * @since 2.0.0
     */

    offset?: number;

    /**
     * The seed of the test order shuffle, or `undefined` to keep the declaration order.
     *
     * @since 2.0.0
     */

    seed?: number;

    /**
     * Which mock cleanup runs before every test.
     *
     * @since 2.0.0
     */

    mocks: { clear: boolean; reset: boolean; restore: boolean };

    /**
     * Whether the suite was built with coverage counters, which the runtime sends back when it ends.
     *
     * @since 2.0.0
     */

    coverage: boolean;
}

/**
 * A message from a remote environment: an event of one suite, tagged with the suite's id.
 *
 * @since 2.0.0
 */

export interface RemoteMessageInterface {
    /**
     * The id that the host gave the suite when it dispatched it.
     *
     * @since 2.0.0
     */

    suite: string;

    /**
     * The event.
     *
     * @since 2.0.0
     */

    event: WorkerEventType;
}
