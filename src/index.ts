/**
 * Type-only imports erased during TypeScript compilation.
 */

import type * as Stubs from '@runtime/mock/stub';
import type * as Timers from '@runtime/timers/timers';
import type { mockModule } from '@runtime/mock/module.mock';
import type { spyOnImplementation } from '@runtime/mock/spy.mock';
import type { expect as expectValue } from '@remotex-labs/xjet-expect';
import type { fnImplementation, mockImplementation } from '@runtime/mock/fn.mock';
import type { DescribeDirectiveInterface, HookDirectiveType, TestDirectiveInterface } from '@runtime/interfaces/api.interface';

/**
 * Exports types
 */

export type { xJetConfig, ConfigInterface, CoverageOptionsInterface, TestRunnerInterface } from '@interfaces/configuration.interface';
export type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';
export type * from '@reports/interfaces/reports-module.interface';
export type { LogEntryInterface, SuiteResultInterface, SummaryInterface, TestResultInterface } from '@services/interfaces/runner-service.interface';
export type * from '@runtime/interfaces/api.interface';
export type { MockState } from '@runtime/mock/mock.state';
export type { ModuleFactoryType } from '@runtime/mock/module.mock';
export type { DeepPartialType } from '@runtime/mock/interfaces/mock-state.interface';
export type { MockOfType, SpyOfType } from '@runtime/mock/interfaces/fn-mock.interface';

/**
 * Exports
 */

export { decodeMessage, encodeError, encodeEvent } from '@components/protocol.component';

/**
 * Export global variables
 */

declare global {
    namespace xJet {
        /**
         * Mocks
         */

        const fn: typeof fnImplementation;
        const mock: typeof mockImplementation & typeof mockModule;
        const spyOn: typeof spyOnImplementation;
        const clearAllMocks: () => void;
        const resetAllMocks: () => void;
        const restoreAllMocks: () => void;
        const stubEnv: typeof Stubs.stubEnv;
        const stubGlobal: typeof Stubs.stubGlobal;
        const unstubAll: typeof Stubs.unstubAll;

        /**
         * Logs
         */

        const log: typeof console.log;
        const info: typeof console.info;
        const warn: typeof console.warn;
        const error: typeof console.error;
        const debug: typeof console.debug;

        /**
         * Timers
         */

        const useFakeTimers: typeof Timers.useFakeTimers;
        const useRealTimers: typeof Timers.useRealTimers;
        const clearAllTimers: typeof Timers.clearAllTimers;
        const runAllTimers: typeof Timers.runAllTimers;
        const runAllTimersAsync: typeof Timers.runAllTimersAsync;
        const runOnlyPendingTimers: typeof Timers.runOnlyPendingTimers;
        const runOnlyPendingTimersAsync: typeof Timers.runOnlyPendingTimersAsync;
        const advanceTimersByTime: typeof Timers.advanceTimersByTime;
        const advanceTimersByTimeAsync: typeof Timers.advanceTimersByTimeAsync;
        const flushPromises: typeof Timers.flushPromises;
        const waitFor: typeof Timers.waitFor;
    }

    const it: TestDirectiveInterface;
    const test: TestDirectiveInterface;
    const expect: typeof expectValue;
    const describe: DescribeDirectiveInterface;
    const beforeAll: HookDirectiveType;
    const afterAll: HookDirectiveType;
    const beforeEach: HookDirectiveType;
    const afterEach: HookDirectiveType;

    /**
     * Fails the running test with a message.
     *
     * @since 2.0.0
     */

    function fail(message?: string): never;
}

export {};
