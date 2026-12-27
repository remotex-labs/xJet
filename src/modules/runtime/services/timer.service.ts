/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FakeTimerInterface, WaitForOptionsInterface } from '@runtime/services/interfaces/timer-service.interface';

/**
 * The timer functions of the worker, captured before any test can fake them.
 *
 * @remarks
 * The async helpers here run on these, so they keep working while fake timers are installed.
 * In an environment without timers, such as a minimal remote sandbox, `setTimeout` and `clearTimeout` stay unset,
 * and the waits fall back to microtask turns.
 * Without `setImmediate`, the waits use the real `setTimeout` saved here, never the global one,
 * which fake timers replace and would never fire.
 *
 * @example
 * ```ts
 * xJet.useFakeTimers();
 * real.now(); // the wall-clock time, not the virtual clock
 * ```
 *
 * @since 2.0.0
 */

export const real = {
    now: Date.now,
    clock: (): number => (typeof performance === 'object' ? performance.now() : Date.now()),
    setTimeout: <typeof globalThis.setTimeout | undefined> globalThis.setTimeout,
    clearTimeout: <typeof globalThis.clearTimeout | undefined> globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
    setImmediate: <(callback: () => void) => unknown> (globalThis.setImmediate ?? ((callback: () => void): unknown =>
        real.setTimeout ? real.setTimeout(callback, 0) : Promise.resolve().then(callback)))
};

/**
 * Waits for the next turn of the event loop, or for the next microtask turn where the environment has no timers.
 *
 * @param ms - How long to wait when timers exist, `0` by default
 * @returns A promise that resolves after the wait
 *
 * @remarks
 * It waits on the real `setTimeout`, so it works while fake timers are installed.
 * Without timers, it ignores `ms` and waits on the `setImmediate` fallback instead.
 *
 * @example
 * ```ts
 * await sleep(20); // resumes after 20 real milliseconds
 * ```
 *
 * @since 2.0.0
 */

export function sleep(ms: number = 0): Promise<void> {
    return new Promise<void>(resolve => real.setTimeout ? real.setTimeout(resolve, ms) : real.setImmediate(resolve));
}

/**
 * The scheduled fake timers, keyed by id, created on first use.
 *
 * @see timers
 * @since 2.0.0
 */

let scheduled: Map<number, FakeTimerInterface> | undefined;

/**
 * Returns the scheduled fake timers, creating the map on first use, so importing this file runs nothing.
 *
 * @returns The timers, keyed by id
 *
 * @remarks
 * Every function here reads the timers through this, never through the variable.
 *
 * @since 2.0.0
 */

function timers(): Map<number, FakeTimerInterface> {
    return scheduled ??= new Map();
}

/**
 * The virtual clock of the fake timers, in milliseconds.
 *
 * @since 2.0.0
 */

let now = 0;

/**
 * The id that the next fake timer receives.
 *
 * @since 2.0.0
 */

let nextId = 1;

/**
 * Schedules a fake timer.
 *
 * @param callback - The function to call
 * @param delay - The delay in milliseconds
 * @param interval - Whether the timer repeats
 * @param args - The arguments that the callback receives
 * @returns The timer id
 *
 * @remarks
 * A negative or missing delay counts as `0`, as in Node.
 * An interval timer repeats every `delay` milliseconds, and at least every millisecond.
 *
 * @since 2.0.0
 */

function schedule(callback: (...args: Array<unknown>) => void, delay: unknown, interval: boolean, args: Array<unknown>): number {
    const ms = Math.max(0, Number(delay) || 0);
    const id = nextId++;
    timers().set(id, { id, callback, args, time: now + ms, interval: interval ? Math.max(1, ms) : null });

    return id;
}

/**
 * Replaces the timer functions and `Date.now` with the virtual clock.
 *
 * @remarks
 * `setTimeout`, `setInterval`, `clearTimeout`, and `clearInterval` schedule on the virtual clock,
 * and `Date.now` reads it, starting from the real time when the fake timers are installed.
 * Callbacks receive the arguments they were scheduled with.
 * Calling it again restarts the virtual clock from the real time but keeps the pending timers.
 *
 * @example
 * ```ts
 * xJet.useFakeTimers();
 * setTimeout(done, 1000);
 * xJet.advanceTimersByTime(1000); // done runs
 * ```
 *
 * @since 1.1.0
 */

export function useFakeTimers(): void {
    now = real.now();
    const global = <Record<string, unknown>> globalThis;
    global.setTimeout = (cb: () => void, delay?: number, ...args: Array<unknown>): number => schedule(cb, delay, false, args);
    global.setInterval = (cb: () => void, delay?: number, ...args: Array<unknown>): number => schedule(cb, delay, true, args);
    global.clearTimeout = global.clearInterval = (id: number): boolean => timers().delete(Number(id));
    Date.now = (): number => now;
}

/**
 * Restores the real timer functions and `Date.now`, and drops every pending fake timer.
 *
 * @remarks
 * Call it after a test that used {@link useFakeTimers}, so later tests see the real clock again.
 * It is safe to call when fake timers are not installed.
 *
 * @example
 * ```ts
 * xJet.useRealTimers();
 * Date.now(); // the real time again
 * ```
 *
 * @since 1.1.0
 */

export function useRealTimers(): void {
    timers().clear();
    Object.assign(globalThis, {
        setTimeout: real.setTimeout,
        clearTimeout: real.clearTimeout,
        setInterval: real.setInterval,
        clearInterval: real.clearInterval
    });
    Date.now = real.now;
}

/**
 * Drops every pending fake timer without running it.
 *
 * @remarks
 * The fake timers stay installed and the virtual clock keeps its time.
 *
 * @example
 * ```ts
 * setTimeout(done, 1000);
 * xJet.clearAllTimers();
 * xJet.runAllTimers(); // done never runs
 * ```
 *
 * @since 1.3.0
 */

export function clearAllTimers(): void {
    timers().clear();
}

/**
 * Returns the pending fake timer that fires first.
 *
 * @param until - The latest virtual time to consider
 * @param only - The ids that may fire, or `undefined` for every timer
 * @returns The next timer, or `undefined` when none is due
 *
 * @remarks
 * Timers that fire at the same time run in the order they were scheduled.
 *
 * @since 2.0.0
 */

function nextTimer(until: number, only?: Set<number>): FakeTimerInterface | undefined {
    let next: FakeTimerInterface | undefined;
    for (const timer of timers().values()) {
        if (timer.time > until || (only && !only.has(timer.id))) continue;
        if (!next || timer.time < next.time) next = timer;
    }

    return next;
}

/**
 * Fires one timer and advances the virtual clock to its time.
 *
 * @param timer - The timer to fire
 *
 * @remarks
 * An interval is rescheduled before its callback runs, so the callback may clear it.
 *
 * @since 2.0.0
 */

function fire(timer: FakeTimerInterface): void {
    now = Math.max(now, timer.time);
    if (timer.interval === null) timers().delete(timer.id);
    else timer.time += timer.interval;

    timer.callback(...timer.args);
}

/**
 * Advances the virtual clock and runs every timer that falls due.
 *
 * @param ms - The milliseconds to advance
 *
 * @remarks
 * Timers that the callbacks schedule also run when they fall within the same window.
 * The clock ends at the target time even when no timer fires.
 *
 * @example
 * ```ts
 * setTimeout(done, 1000);
 * xJet.advanceTimersByTime(500); // done has not run yet
 * xJet.advanceTimersByTime(500); // done runs
 * ```
 *
 * @since 1.1.0
 */

export function advanceTimersByTime(ms: number = 0): void {
    const until = now + ms;
    for (let timer = nextTimer(until); timer; timer = nextTimer(until)) fire(timer);
    now = until;
}

/**
 * Runs every pending timer, including the timers that the callbacks schedule.
 *
 * @throws Error - When more than 100,000 timers run, which signals an endless interval
 *
 * @remarks
 * The virtual clock jumps to the time of each timer as it fires.
 * An interval keeps rescheduling itself,
 * so a run with an active interval ends in the error unless its callback clears it.
 *
 * @example
 * ```ts
 * setTimeout(done, 60_000);
 * xJet.runAllTimers(); // done runs, and the clock moves a minute forward
 * ```
 *
 * @since 1.1.0
 */

export function runAllTimers(): void {
    for (let count = 0, timer = nextTimer(Infinity); timer; timer = nextTimer(Infinity)) {
        if (++count > 100_000) throw new Error('runAllTimers ran 100000 timers, an interval probably never stops.');
        fire(timer);
    }
}

/**
 * Runs only the timers that are pending now, not the ones that their callbacks schedule.
 *
 * @remarks
 * Each pending timer fires once, an interval included, so it is the safe choice when an interval is active.
 *
 * @example
 * ```ts
 * setInterval(tick, 100);
 * xJet.runOnlyPendingTimers(); // tick runs once
 * ```
 *
 * @since 1.1.0
 */

export function runOnlyPendingTimers(): void {
    const pending = new Set(timers().keys());
    for (let timer = nextTimer(Infinity, pending); timer; timer = nextTimer(Infinity, pending)) {
        pending.delete(timer.id);
        fire(timer);
    }
}

/**
 * Waits until every promise that is already settled has run its callbacks.
 *
 * @returns A promise that resolves on the next turn of the real event loop
 *
 * @remarks
 * It waits on the real `setImmediate`, so it works while fake timers are installed.
 *
 * @example
 * ```ts
 * load();
 * await xJet.flushPromises();
 * expect(state.loaded).toBe(true);
 * ```
 *
 * @since 2.0.0
 */

export function flushPromises(): Promise<void> {
    return new Promise<void>(resolve => real.setImmediate(resolve));
}

/**
 * Advances the virtual clock like {@link advanceTimersByTime} and lets promises settle after each timer.
 *
 * @param ms - The milliseconds to advance
 *
 * @remarks
 * Use it when a timer callback starts async work whose own timers must also fall within the window.
 *
 * @example
 * ```ts
 * setTimeout(() => load().then(done), 1000);
 * await xJet.advanceTimersByTimeAsync(1000); // done runs
 * ```
 *
 * @since 2.0.0
 */

export async function advanceTimersByTimeAsync(ms: number = 0): Promise<void> {
    const until = now + ms;
    await flushPromises();
    for (let timer = nextTimer(until); timer; timer = nextTimer(until)) {
        fire(timer);
        await flushPromises();
    }

    now = until;
}

/**
 * Runs every pending timer like {@link runAllTimers} and lets promises settle after each timer.
 *
 * @throws Error - When more than 100,000 timers run, which signals an endless interval
 *
 * @remarks
 * It also lets promises settle before the first timer,
 * so the run includes a timer that a settled promise schedules.
 *
 * @example
 * ```ts
 * setTimeout(() => load().then(done), 1000);
 * await xJet.runAllTimersAsync(); // done runs
 * ```
 *
 * @since 1.3.0
 */

export async function runAllTimersAsync(): Promise<void> {
    await flushPromises();
    for (let count = 0, timer = nextTimer(Infinity); timer; timer = nextTimer(Infinity)) {
        if (++count > 100_000) throw new Error('runAllTimersAsync ran 100000 timers, an interval probably never stops.');
        fire(timer);
        await flushPromises();
    }
}

/**
 * Runs the pending timers like {@link runOnlyPendingTimers} and lets promises settle after each timer.
 *
 * @remarks
 * The set of pending timers is fixed before the first promise settles,
 * so the run skips a timer that a settled promise schedules.
 *
 * @example
 * ```ts
 * setInterval(tick, 100);
 * await xJet.runOnlyPendingTimersAsync(); // tick runs once
 * ```
 *
 * @since 1.3.0
 */

export async function runOnlyPendingTimersAsync(): Promise<void> {
    const pending = new Set(timers().keys());
    await flushPromises();
    for (let timer = nextTimer(Infinity, pending); timer; timer = nextTimer(Infinity, pending)) {
        pending.delete(timer.id);
        fire(timer);
        await flushPromises();
    }
}

/**
 * Retries a check until it passes or the timeout runs out.
 *
 * @typeParam T - The value that the check returns
 *
 * @param check - The check to retry, which passes when it does not throw and returns anything but `false` or `null`
 * @param options - The timeout and the retry interval, `1000` and `20` milliseconds by default
 * @returns The value that the passing check returned
 *
 * @throws Error - The last error of the check, or a timeout error when its last try returned `false` or `null`
 *
 * @remarks
 * The retries wait on the real timers, so they work while fake timers are installed.
 * Use it for conditions that settle on their own, such as file watchers or other processes.
 *
 * @example
 * ```ts
 * await xJet.waitFor(() => expect(watcher.changes).toHaveLength(1));
 * ```
 *
 * @since 2.0.0
 */

export async function waitFor<T>(check: () => T | Promise<T>, options: WaitForOptionsInterface = {}): Promise<T> {
    const { timeout = 1000, interval = 20 } = options;
    const deadline = real.now() + timeout;
    let lastError: unknown;

    for (;;) {
        try {
            const value = await check();
            if (value !== false && value !== null) return value;
            lastError = undefined;
        } catch (error) {
            lastError = error;
        }

        if (real.now() >= deadline) throw lastError ?? new Error(`waitFor timed out after ${ timeout } ms.`);
        await sleep(interval);
    }
}
