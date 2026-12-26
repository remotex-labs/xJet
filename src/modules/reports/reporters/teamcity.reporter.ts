/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ConfigInterface } from '@interfaces/configuration.interface';
import type { ReporterInterface } from '@reports/interfaces/reports-module.interface';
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
 * Each spec file opens a `testSuite`, each `describe` a nested one, and each test reports
 * `testStarted`, then `testFailed` or `testIgnored`, then `testFinished` with its duration, as soon as it ends.
 * Every message carries the `flowId` of its suite, so the suites that run at once stay apart in the tree.
 * A test names its place as a `locationHint`, which the IDE opens on a double click.
 * A suite error, such as a build error or a failing `afterAll`, is a failed test named after the file,
 * and a log becomes a `message`.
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
     * Creates the reporter.
     *
     * @param config - The configuration of the run, which the reports module hands every reporter
     * @param stream - Where the messages go, standard output by default
     *
     * @remarks
     * The messages stream as the tests end, so the reporter needs nothing from the configuration.
     *
     * @since 2.0.0
     */

    constructor(config?: ConfigInterface, private readonly stream: { write(text: string): unknown } = process.stdout) {
        void config;
    }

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
        this.message('testSuiteStarted', flow(source, runner), { name: title(source, runner), locationHint: `file://${ source }` });
    }

    /**
     * Reports a finished test, after opening and closing the `describe` blocks around it.
     *
     * @param source - The absolute path of the spec
     * @param test - The result of the test
     * @param runner - The remote runner, absent for a local worker
     *
     * @example
     * ```ts
     * reporter.testEnd('/app/a.spec.ts', test); // testStarted, then testFinished, with the name and duration
     * ```
     *
     * @since 2.0.0
     */

    testEnd(source: string, test: TestResultInterface, runner?: string): void {
        const id = flow(source, runner);
        this.enter(id, test.path);

        const where = test.location ? `file://${ test.location.file }:${ test.location.line }` : `file://${ source }`;
        this.message('testStarted', id, { name: test.name, locationHint: where });
        if (test.status === 'skipped' || test.status === 'todo') {
            this.message('testIgnored', id, { name: test.name, message: test.status === 'todo' ? 'TODO' : 'Skipped' });
        } else if (test.status === 'failed') {
            this.failed(id, test.name, test.errors);
        }

        this.message('testFinished', id, { name: test.name, duration: String(Math.round(test.duration)) });
    }

    /**
     * Prints a log of a spec as a message, a warning for `warn` and an error for `error`.
     *
     * @param source - The absolute path of the spec
     * @param entry - The log entry
     * @param runner - The remote runner, absent for a local worker
     *
     * @example
     * ```ts
     * reporter.log('/app/a.spec.ts', entry); // ##teamcity[message text='value is 42' status='NORMAL' ...]
     * ```
     *
     * @since 2.0.0
     */

    log(source: string, entry: LogEntryInterface, runner?: string): void {
        const status = entry.level === 'error' ? 'ERROR' : entry.level === 'warn' ? 'WARNING' : 'NORMAL';
        this.message('message', flow(source, runner), { text: strip(entry.message), status });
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
            this.message('testStarted', id, { name, locationHint: `file://${ result.source }` });
            this.failed(id, name, result.errors);
            this.message('testFinished', id, { name, duration: '0' });
        }

        this.message('testSuiteFinished', id, { name: title(result.source, result.runner) });
        this.open.delete(id);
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
     * @since 2.0.0
     */

    private failed(id: string, name: string, errors: TestResultInterface['errors']): void {
        const details = errors.map(error => [ strip(error.message), error.frames[0] ? strip(codeFrame(error.frames[0])) : '', plainError(error) ]
            .filter(Boolean)
            .join('\n\n')).join('\n\n');

        this.message('testFailed', id, { name, message: strip(`${ errors[0]?.name }: ${ errors[0]?.message }`).split('\n')[0], details });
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
