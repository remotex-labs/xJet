/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { FrameInterface } from '@providers/interfaces/stack-provider.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
import type { TestStartInterface } from '@services/interfaces/runner-service.interface';
import type { LogEntryInterface, SuiteResultInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';

/**
 * Imports
 */

import { strip } from '@remotex-labs/xansi';
import { codeFrame, plainError, short } from '@reports/components/format.component';

/**
 * Prints the run as TeamCity service messages, the format that IntelliJ IDEA and TeamCity read to build a test tree.
 *
 * @remarks
 * Each spec file opens a `testSuite`, and each `describe` a nested one.
 * A test reports `testStarted` as it starts, so the tree shows it running,
 * then `testFailed` or `testIgnored`, and `testFinished` with its duration as it ends.
 * A todo or skipped test carries `metainfo` as `xjet:todo` or `xjet:skip`, which the xJet plugin shows as its icon.
 * Every message carries the `flowId` of its suite, so the suites that run at once stay apart in the tree.
 * A test names its place as a `locationHint`, which the IDE opens on a double click.
 * A suite error, such as a build error or a failing `afterAll`, is a failed test named after the file.
 * A log of the running test is its `testStdOut` or `testStdErr`, and any other log becomes a `message`.
 *
 * @example
 * ```bash
 * xjet --reporter teamcity
 * ```
 *
 * @since 2.0.0
 */

export class TeamcityReporter implements ReporterInterface {
    /**
     * The `describe` blocks that are open in each flow, outermost first.
     *
     * @since 2.0.0
     */

    private readonly open = new Map<string, Array<string>>();

    /**
     * The full path of the test that runs in each flow, its `describe` names and its own name.
     *
     * @remarks
     * A log whose path matches belongs to that test, so it goes to the test's output.
     *
     * @since 2.0.0
     */

    private readonly running = new Map<string, string>();

    /**
     * Creates the reporter.
     *
     * @param config - The configuration of the run, which the reports module hands every reporter
     * @param stream - Where the messages go, standard output by default
     *
     * @remarks
     * The messages stream as the tests run, so the reporter reads only `noStackTrace` from the configuration.
     *
     * @since 2.0.0
     */

    constructor(private readonly config?: ConfigInterface, private readonly stream: { write(text: string): unknown } = process.stdout) {}

    /**
     * Opens the suite of a spec file.
     *
     * @param source - The absolute path of the spec
     * @param runner - The remote runner, absent for a local worker
     *
     * @example
     * ```ts
     * reporter.suiteStart('/app/a.spec.ts'); // ##teamcity[testSuiteStarted name='a.spec.ts' flowId='...']
     * ```
     *
     * @since 2.0.0
     */

    suiteStart(source: string, runner?: string): void {
        this.open.set(flow(source, runner), []);
        this.message('testSuiteStarted', flow(source, runner), { name: title(source, runner), locationHint: hint(source) });
    }

    /**
     * Reports a test that starts, after opening and closing the `describe` blocks around it.
     *
     * @param source - The absolute path of the spec
     * @param test - The test that starts
     * @param runner - The remote runner, absent for a local worker
     *
     * @example
     * ```ts
     * reporter.testStart('/app/a.spec.ts', { path: [], name: 'reads' }); // ##teamcity[testStarted name='reads' ...]
     * ```
     *
     * @since 2.0.0
     */

    testStart(source: string, test: TestStartInterface, runner?: string): void {
        const id = flow(source, runner);
        const metainfo = test.status === 'todo' ? 'xjet:todo' : test.status === 'skipped' ? 'xjet:skip' : undefined;

        this.enter(id, test.path);
        this.running.set(id, key(test.path, test.name));
        this.message('testStarted', id, { name: test.name, locationHint: hint(source, test.location), ...metainfo ? { metainfo } : {} });
    }

    /**
     * Reports a finished test, starting it first when no {@link TeamcityReporter.testStart} came before.
     *
     * @param source - The absolute path of the spec
     * @param test - The result of the test
     * @param runner - The remote runner, absent for a local worker
     *
     * @example
     * ```ts
     * reporter.testEnd('/app/a.spec.ts', test); // testFailed or testIgnored when it did not pass, then testFinished
     * ```
     *
     * @since 2.0.0
     */

    testEnd(source: string, test: TestResultInterface, runner?: string): void {
        const id = flow(source, runner);
        if (this.running.get(id) !== key(test.path, test.name)) {
            const { path, name, location, status } = test;
            this.testStart(source, { path, name, location, ...status === 'todo' || status === 'skipped' ? { status } : {} }, runner);
        }
        this.running.delete(id);

        if (test.status === 'skipped' || test.status === 'todo') {
            this.message('testIgnored', id, { name: test.name, message: test.status === 'todo' ? 'TODO' : 'Skipped' });
        } else if (test.status === 'failed') {
            this.failed(id, test.name, test.errors);
        }

        this.message('testFinished', id, { name: test.name, duration: String(Math.round(test.duration)) });
    }

    /**
     * Prints a log of a spec, as the output of the running test when it belongs to that test.
     *
     * @param source - The absolute path of the spec
     * @param entry - The log entry
     * @param runner - The remote runner, absent for a local worker
     *
     * @remarks
     * A `warn` or `error` log of the test is its `testStdErr`, and any other level its `testStdOut`.
     * A log outside a test, such as one from a `beforeAll` hook, is a `message`,
     * a warning for `warn` and an error for `error`.
     *
     * @example
     * ```ts
     * reporter.log('/app/a.spec.ts', entry); // ##teamcity[testStdOut name='reads' out='value is 42|n' ...]
     * ```
     *
     * @since 2.0.0
     */

    log(source: string, entry: LogEntryInterface, runner?: string): void {
        const id = flow(source, runner);
        const text = strip(entry.message);
        const error = entry.level === 'error' || entry.level === 'warn';
        if (this.running.get(id) === key(entry.path.slice(0, -1), entry.path.at(-1) ?? '')) {
            this.message(error ? 'testStdErr' : 'testStdOut', id, { name: entry.path.at(-1)!, out: `${ text }\n` });

            return;
        }

        this.message('message', id, { text, status: entry.level === 'error' ? 'ERROR' : error ? 'WARNING' : 'NORMAL' });
    }

    /**
     * Closes the `describe` blocks and the suite of a spec file, after reporting the errors of the suite.
     *
     * @param result - The result of the suite
     *
     * @example
     * ```ts
     * reporter.suiteEnd(result); // ##teamcity[testSuiteFinished name='a.spec.ts' ...]
     * ```
     *
     * @since 2.0.0
     */

    suiteEnd(result: SuiteResultInterface): void {
        const id = flow(result.source, result.runner);
        this.enter(id, []);

        if (result.errors.length) {
            const name = short(result.source);
            this.message('testStarted', id, { name, locationHint: hint(result.source) });
            this.failed(id, name, result.errors);
            this.message('testFinished', id, { name, duration: '0' });
        }

        this.message('testSuiteFinished', id, { name: title(result.source, result.runner) });
        this.open.delete(id);
        this.running.delete(id);
    }

    /**
     * Closes and opens `describe` blocks until the flow sits in the given path.
     *
     * @param id - The flow
     * @param path - The names of the `describe` blocks that must be open, outermost first
     *
     * @since 2.0.0
     */

    private enter(id: string, path: Array<string>): void {
        const stack = this.open.get(id) ?? [];
        let same = 0;
        while (same < stack.length && same < path.length && stack[same] === path[same]) same++;

        while (stack.length > same) this.message('testSuiteFinished', id, { name: stack.pop()! });
        for (const name of path.slice(same)) {
            stack.push(name);
            this.message('testSuiteStarted', id, { name });
        }

        this.open.set(id, stack);
    }

    /**
     * Reports the failure of a test, with the first error as the message and every error in full as the details.
     *
     * @param id - The flow
     * @param name - The name of the test
     * @param errors - Its errors
     *
     * @remarks
     * When the first error compared two values, the message is a `comparisonFailure` with `expected` and `actual`,
     * which IntelliJ IDEA opens in its diff viewer.
     *
     * @since 2.0.0
     */

    private failed(id: string, name: string, errors: TestResultInterface['errors']): void {
        const details = errors.map(error => [ strip(error.message), error.frames[0] ? strip(codeFrame(error.frames[0])) : '', plainError(error, !this.config?.noStackTrace) ]
            .filter(Boolean)
            .join('\n\n')).join('\n\n');

        const first = errors[0];
        const compared: Record<string, string> = first?.expected === undefined ? {} : { type: 'comparisonFailure', expected: first.expected, actual: first.actual ?? '' };
        this.message('testFailed', id, { name, message: strip(`${ first?.name }: ${ first?.message }`).split('\n')[0], details, ...compared });
    }

    /**
     * Writes one service message.
     *
     * @param type - The message type, such as `testStarted`
     * @param id - The flow
     * @param attributes - The attributes, which are escaped
     *
     * @since 2.0.0
     */

    private message(type: string, id: string, attributes: Record<string, string>): void {
        const values = Object.entries({ ...attributes, flowId: id }).map(([ key, value ]) => `${ key }='${ escape(value) }'`).join(' ');
        this.stream.write(`##teamcity[${ type } ${ values }]\n`);
    }
}

/**
 * Escapes a value for a service message, where `|`, quotes, line breaks, and brackets are written with a `|` in front.
 *
 * @param value - The value
 * @returns The escaped value
 *
 * @example
 * ```ts
 * escape("it's [1]"); // "it|'s |[1|]"
 * ```
 *
 * @since 2.0.0
 */

function escape(value: string): string {
    return value.replace(/[|'\n\r[\]]/g, char => `|${ char === '\n' ? 'n' : char === '\r' ? 'r' : char }`);
}

/**
 * Names the flow of a suite, which keeps the messages of suites that run at once apart.
 *
 * @param source - The absolute path of the spec
 * @param runner - The remote runner, absent for a local worker
 * @returns The flow id
 *
 * @since 2.0.0
 */

function flow(source: string, runner?: string): string {
    return runner ? `${ runner }:${ source }` : source;
}

/**
 * Names the suite of a spec file, with its runner in a remote run.
 *
 * @param source - The absolute path of the spec
 * @param runner - The remote runner, absent for a local worker
 * @returns The title, such as `src/a.spec.ts` or `src/a.spec.ts [sandbox]`
 *
 * @since 2.0.0
 */

function title(source: string, runner?: string): string {
    return runner ? `${ short(source) } [${ runner }]` : short(source);
}

/**
 * Builds the key of a test in a flow, from its `describe` names and its own name.
 *
 * @param path - The names of the `describe` blocks around the test
 * @param name - The name of the test
 * @returns The names, joined with a character that no name holds
 *
 * @remarks
 * A log names its test with the same path plus the test's name, so the two keys match.
 *
 * @since 2.0.0
 */

function key(path: Array<string>, name: string): string {
    return [ ...path, name ].join('\0');
}

/**
 * Builds the `locationHint` of a test or a suite.
 *
 * @param source - The absolute path of the spec
 * @param location - Where the test is declared, absent for a suite or an unknown place
 * @returns The `file://` URL, with the line of the location when there is one
 *
 * @since 2.0.0
 */

function hint(source: string, location?: FrameInterface): string {
    return location ? `file://${ location.file }:${ location.line }` : `file://${ source }`;
}
