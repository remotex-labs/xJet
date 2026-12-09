/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageCountsInterface } from '@coverage/services/interfaces/collector-service.interface';
import type { ErrorPayloadInterface, LogLevelType, WorkerEventType, WorkerOptionsInterface } from '@interfaces/events.interface';

/**
 * Imports
 */

import * as timers from '@runtime/timers/timers';
import { expect } from '@remotex-labs/xjet-expect';
import { spyOnImplementation } from '@runtime/mock/spy.mock';
import { COVERAGE_GLOBAL } from '@constants/coverage.constant';
import { toPayload } from '@runtime/components/error.component';
import { mockModule, moduleStub } from '@runtime/mock/module.mock';
import { stubEnv, stubGlobal, unstubAll } from '@runtime/mock/stub';
import { fnImplementation, mockImplementation } from '@runtime/mock/fn.mock';
import { callSite, setScriptFile } from '@runtime/components/location.component';
import { attributeError, clearAllMocks, createDescribeApi, createHookApi, createTestApi } from '@runtime/suite';
import { resetAllMocks, restoreAllMocks, root, runningPath, runSuite, setDefaultTimeout } from '@runtime/suite';

/**
 * Sends an event of the suite to the host.
 *
 * @since 2.0.0
 */

export type EmitType = (event: WorkerEventType) => void;

/**
 * Defines the test API on `globalThis` and routes the console to the host.
 *
 * @param options - The options of the suite
 * @param emit - Sends an event to the host
 * @param format - Turns the arguments of a log call into one line, as `console.log` would
 * @param extras - More globals for the environment, such as `require` and `__filename` in a worker
 *
 * @remarks
 * The local worker and the remote runtime install the same API, so a spec behaves the same in both.
 * Logs carry the test that wrote them and their call site, and the host prints them under the suite.
 * `console` is replaced rather than patched, so an environment that hands the suite its own console,
 * such as a sandbox server, keeps logging to its own output.
 *
 * @since 2.0.0
 */

export function installGlobals(
    options: WorkerOptionsInterface, emit: EmitType, format: (...args: Array<unknown>) => string, extras: Record<string, unknown> = {}
): void {
    // Set before the spec declares anything, since a remote spec declares its tests before the suite starts
    setScriptFile(options.script, options.offset);
    setDefaultTimeout(options.timeout);

    // The counters of an earlier suite in the same realm must not count again
    if (options.coverage) (<Record<string, unknown>> globalThis)[COVERAGE_GLOBAL] = {};

    const logger = (level: LogLevelType) => (...args: Array<unknown>): void => {
        emit({ kind: 'log', level, message: format(...args), path: runningPath, location: callSite() });
    };

    const log = { log: logger('info'), info: logger('info'), warn: logger('warn'), error: logger('error'), debug: logger('debug') };

    // A console of its own, so a remote environment that shares its console with the suite keeps its own logging
    const original = typeof console === 'object' && console ? console : {};
    Object.defineProperty(globalThis, 'console', {
        value: Object.assign(Object.create(original), log, { trace: log.debug }),
        writable: true,
        configurable: true
    });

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
        __xJetModule: moduleStub,
        ...extras
    });
}

/**
 * Collects the suite, runs it, and reports its end.
 *
 * @param options - The options of the suite
 * @param emit - Sends an event to the host
 * @param collect - Runs the suite script, which declares the tests; empty when the script already ran
 *
 * @remarks
 * Errors outside any test, such as a throw while the script declares its tests
 * or an uncaught error between two tests, become errors of the suite.
 * Uncaught errors are caught through `process` where the environment has one.
 *
 * @since 2.0.0
 */

export async function executeSuite(
    options: WorkerOptionsInterface, emit: EmitType, collect: () => void
): Promise<void> {
    const start = Date.now();
    const errors: Array<ErrorPayloadInterface> = [];
    const onError = (error: unknown): void => {
        if (!attributeError(error)) errors.push(toPayload(error));
    };

    const host = (<{ process?: NodeJS.Process }> globalThis).process;
    if (typeof host?.on === 'function') {
        host.on('uncaughtException', onError);
        host.on('unhandledRejection', onError);
    }

    try {
        collect();
        if (root.children.length === 0) errors.push({ name: 'Error', message: 'The suite does not declare any test.' });
        else await runSuite(options, emit);

        // A timer turn and an immediate turn more, so errors from work that a test left running still land in this suite
        await timers.sleep();
        await new Promise<void>(resolve => timers.real.setImmediate(resolve));
    } catch (error) {
        errors.push(toPayload(error));
    }

    const coverage = options.coverage ? <Record<string, CoverageCountsInterface>> (<Record<string, unknown>> globalThis)[COVERAGE_GLOBAL] : undefined;
    emit({ kind: 'done', duration: Date.now() - start, errors, coverage });
}
