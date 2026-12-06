/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface, LogLevelType, WorkerEventType, WorkerOptionsInterface } from '@events/interfaces/events.interface';

/**
 * Imports
 */

import { format } from 'node:util';
import { dirname } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { createRequire } from 'node:module';
import * as timers from '@runtime/timers/timers';
import { Session } from 'node:inspector/promises';
import { expect } from '@remotex-labs/xjet-expect';
import { spyOnImplementation } from '@runtime/mock/spy.mock';
import { parentPort, workerData } from 'node:worker_threads';
import { toPayload } from '@runtime/components/error.component';
import { mockModule, moduleStub } from '@runtime/mock/module.mock';
import { stubEnv, stubGlobal, unstubAll } from '@runtime/mock/stub';
import { mockImplementation, fnImplementation } from '@runtime/mock/fn.mock';
import { callSite, setScriptFile } from '@runtime/components/location.component';
import { attributeError, clearAllMocks, createDescribeApi, createHookApi, createTestApi } from '@runtime/suite';
import { resetAllMocks, restoreAllMocks, root, runningPath, runSuite, setDefaultTimeout } from '@runtime/suite';

/**
 * The options that the host passed to this worker.
 *
 * @since 2.0.0
 */

const options = <WorkerOptionsInterface> workerData;

Error.stackTraceLimit = 50;

/**
 * Sends an event to the host.
 *
 * @param event - The event
 *
 * @since 2.0.0
 */

function emit(event: WorkerEventType): void {
    parentPort!.postMessage(event);
}

/**
 * Builds a log function that sends its arguments to the host instead of writing them.
 *
 * @param level - The level of the log line
 * @returns The function
 *
 * @remarks
 * The arguments are formatted like `console.log` formats them, `%s` placeholders included.
 * The host prints the line under its suite, so output never interleaves with the live report.
 *
 * @since 2.0.0
 */

function logger(level: LogLevelType): (...args: Array<unknown>) => void {
    return (...args: Array<unknown>): void => {
        emit({ kind: 'log', level, message: format(...args), path: runningPath, location: callSite() });
    };
}

const log = {
    log: logger('info'),
    info: logger('info'),
    warn: logger('warn'),
    error: logger('error'),
    debug: logger('debug')
};

Object.assign(console, { ...log, trace: log.debug });

Object.assign(globalThis, {
    expect,
    it: createTestApi(),
    test: createTestApi(),
    describe: createDescribeApi(),
    beforeAll: createHookApi('beforeAll'),
    afterAll: createHookApi('afterAll'),
    beforeEach: createHookApi('beforeEach'),
    afterEach: createHookApi('afterEach'),
    fail: (message = 'fail() was called.'): never => {
        throw Object.assign(new Error(message), { name: 'FailError' });
    },
    xJet: {
        ...log,
        ...timers,
        fn: fnImplementation,
        mock: (target: unknown, implementation?: never): unknown =>
            typeof target === 'string' ? mockModule(target, implementation!) : mockImplementation(target, implementation),
        spyOn: spyOnImplementation,
        stubEnv,
        stubGlobal,
        unstubAll,
        clearAllMocks,
        resetAllMocks,
        restoreAllMocks
    },
    require: createSuiteRequire(options.source),
    module: { exports: {} },
    __filename: options.source,
    __dirname: dirname(options.source),
    __xJetUrl: pathToFileURL(options.source).href,
    __xJetModule: moduleStub
});

/**
 * Builds the `require` of the suite, whose package exports can be mocked.
 *
 * @param source - The spec file that requires resolve from
 * @returns The `require` function
 *
 * @remarks
 * Packages that the build leaves external often define their exports as getters, which `xJet.mock` cannot replace.
 * The first `require` of a package swaps its cached exports for a plain copy, so every importer shares one object
 * with writable properties, and a mock of an export reaches the code under test.
 * Node.js built-in modules already have writable exports and are returned as they are.
 *
 * @since 1.0.0
 */

function createSuiteRequire(source: string): NodeJS.Require {
    const base = createRequire(source);
    const copied = new Set<string>();
    const suiteRequire = (id: string): unknown => {
        const exports = base(id);
        const path = base.resolve(id);
        const cached = base.cache[path];
        if (!cached || copied.has(path)) return cached ? cached.exports : exports;

        copied.add(path);
        if (typeof cached.exports === 'object' && cached.exports !== null) cached.exports = { ...cached.exports };

        return cached.exports;
    };

    return Object.assign(suiteRequire, base);
}

/**
 * Starts V8 precise coverage for this worker.
 *
 * @returns The inspector session, or `undefined` when coverage is off
 *
 * @remarks
 * Block coverage with call counts gives branch-level data, which the host maps back to the sources.
 *
 * @since 2.0.0
 */

async function startCoverage(): Promise<Session | undefined> {
    if (!options.coverage) return undefined;
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });

    return session;
}

/**
 * Runs the suite script and its tests, then reports the end of the suite.
 *
 * @remarks
 * Errors outside any test, such as a throw while the script registers its tests
 * or an uncaught error between two tests, become errors of the suite.
 *
 * @since 2.0.0
 */

async function main(): Promise<void> {
    const start = performance.now();
    const errors: Array<ErrorPayloadInterface> = [];
    const onError = (error: unknown): void => {
        if (!attributeError(error)) errors.push(toPayload(error));
    };

    process.on('uncaughtException', onError);
    process.on('unhandledRejection', onError);
    setScriptFile(options.script);
    setDefaultTimeout(options.timeout);

    const session = await startCoverage();

    try {
        runInThisContext(readFileSync(options.script, 'utf8'), { filename: options.script });
        if (root.children.length === 0) errors.push({ name: 'Error', message: 'The suite does not declare any test.' });
        else await runSuite(options, emit);

        // A timer turn and an immediate turn more, so errors from work that a test left running still land in this suite
        await new Promise(resolve => timers.real.setTimeout(resolve, 0));
        await new Promise(resolve => timers.real.setImmediate(resolve));
    } catch (error) {
        errors.push(toPayload(error));
    }

    let coverage: Array<unknown> | undefined;
    if (session) {
        const { result } = await session.post('Profiler.takePreciseCoverage');
        const url = pathToFileURL(options.script).href;
        coverage = result.filter(script => script.url === url || script.url === options.script).map(script => script.functions).flat();
        session.disconnect();
    }

    emit({ kind: 'done', duration: performance.now() - start, errors, coverage });
}

main();
