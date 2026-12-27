/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RuntimeOptionsInterface } from '@runtime/interfaces/suite.interface';

/**
 * Imports
 */

import { expect } from '@remotex-labs/xjet-expect';
import { LogLevel } from '@constants/protocol.constant';
import * as timers from '@runtime/services/timer.service';
import { spyOnImplementation } from '@runtime/mock/spy.mock';
import { format } from '@runtime/components/printf.component';
import { stripAnsi } from '@runtime/components/ansi.component';
import { SuiteService } from '@runtime/services/suite.service';
import { mockModule, moduleStub } from '@runtime/mock/module.mock';
import { stubEnv, stubGlobal, unstubAll } from '@runtime/mock/stub.mock';
import { fnImplementation, mockImplementation } from '@runtime/mock/fn.mock';
import { clearAllMocks, resetAllMocks, restoreAllMocks } from '@runtime/states/mock.state';

/**
 * Sets up the runtime of one suite in the environment that runs it, and returns the function that runs it.
 *
 * @param options - The suite id, the default timeout, and where the spec sits in the script
 * @param dispatch - Receives the bytes of every event, the global `dispatch` of a remote environment
 * @param target - The object that receives the globals, the global object by default
 * @returns The function that loads the spec and runs it, which resolves after `done` is sent
 *
 * @remarks
 * This file is built once into `dist/runtime.js`, a script that puts this function on the global `__xJetRuntime`,
 * and a dispatched suite is that script, the spec bundle, and the calls that start it.
 * The globals of a spec are set here: `describe`, `test`, `it`, the hooks, `expect`, `fail`, and `xJet`,
 * where `expect` is the one of xjet-expect with `toMatchSnapshot` and `toMatchInlineSnapshot` added,
 * which holds the mocks, the fake timers, the stubs, and the log methods.
 * `xJet.mock` of a binding finds it on the global, where a `cjs` bundle that runs as a script puts its functions,
 * so it needs the `cjs` format.
 * `xJet.mock` of a module by its id registers a factory, which `__xJetModule` reads,
 * since the mock plugin routes every import of that module through it.
 * The console becomes one of its own whose calls are sent as `log` events,
 * so a remote environment that shares its console keeps its own logging.
 *
 * @example
 * ```ts
 * const run = install({ suite: 1, timeout: 5000, file: '/app/a.spec.ts', offset: 2 }, dispatch);
 * await run(() => spec());
 * ```
 *
 * @since 2.0.0
 */

export function install(
    options: RuntimeOptionsInterface, dispatch: (data: Uint8Array) => void, target: object = globalThis
): (collect: () => unknown) => Promise<void> {
    const suite = new SuiteService(options, dispatch);
    const logger = (level: LogLevel) => (...args: Array<unknown>): void => suite.log(level, format(...args));
    const log = { log: logger(LogLevel.Info), info: logger(LogLevel.Info), warn: logger(LogLevel.Warn), error: logger(LogLevel.Error), debug: logger(LogLevel.Debug) };

    Object.defineProperty(target, 'console', {
        value: Object.assign(Object.create(typeof console === 'object' ? console : null), log, { trace: log.debug }),
        writable: true,
        configurable: true
    });

    const snapshotExpect = Object.assign((received: unknown, ...rest: Array<never>): unknown => Object.assign(expect(received, ...rest), {
        toMatchSnapshot: (hint?: string): void => suite.snapshots.match(suite.testName(), received, hint),
        toMatchInlineSnapshot: (snapshot?: string): void => suite.snapshots.matchInline(received, snapshot, suite.callSite())
    }), expect);

    Object.assign(target, suite.globals(), {
        expect: snapshotExpect,
        xJet: {
            ...log,
            ...Object.fromEntries(Object.entries(timers).filter(([ name ]) => name !== 'real')),
            stripAnsi,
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
        fail: (error?: unknown): never => {
            if (typeof (<Error | undefined> error)?.message === 'string') throw error;
            const message = error === undefined ? 'fail() was called.' : typeof error === 'string' ? error : format(error);

            throw Object.assign(new Error(message), { name: 'FailError' });
        }
    });

    return (collect: () => unknown): Promise<void> => suite.run(collect);
}
