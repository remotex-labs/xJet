/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FakeTimerInterface, WaitForOptionsInterface } from '@runtime/timers/interfaces/timers.interface';

/**
 * The timer functions of the worker, captured before any test can fake them.
 *
 * @remarks
 * Test timeouts and the async helpers run on these, so they keep working while fake timers are installed.
 * An environment without timers, such as a minimal remote sandbox, leaves `setTimeout` and `clearTimeout` unset:
 * tests then run without timeouts, and the waits fall back to microtask turns.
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
        typeof globalThis.setTimeout === 'function' ? globalThis.setTimeout(callback, 0) : Promise.resolve().then(callback)))
};

/**
 * Waits for the next turn of the event loop, or for the next microtask turn where the environment has no timers.
 *
 * @param ms - How long to wait when timers exist, `0` by default
 * @returns A promise that resolves after the wait
 *
 * @since 2.0.0
 */

export function sleep(ms: number = 0): Promise<void> {
    return new Promise<void>(resolve => real.setTimeout ? real.setTimeout(resolve, ms) : real.setImmediate(resolve));
}

/**
 * The scheduled fake timers, keyed by id.
 *
 * @since 2.0.0
 */

const timers = new Map<number, FakeTimerInterface>();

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
 * @param interval - The repeat interval, or `null` for a one-shot timer
 * @param args - The arguments that the callback receives
 * @returns The timer id
 *
 * @remarks
 * A negative or missing delay counts as `0`, as in Node.
 *
 * @since 2.0.0
 */

function schedule(callback: (...args: Array<unknown>) => void, delay: unknown, interval: boolean, args: Array<unknown>): number {
    const ms = Math.max(0, Number(delay) || 0);
    const id = nextId++;
    timers.set(id, { id, callback, args, time: now + ms, interval: interval ? Math.max(1, ms) : null });

    return id;
}

/**
 * Replaces the timer functions and `Date.now` with the virtual clock.
 *
 * @remarks
 * `setTimeout`, `setInterval`, `clearTimeout`, and `clearInterval` schedule on the virtual clock,
 * and `Date.now` reads it, starting from the real time when the fake timers are installed.
 * Callbacks receive the arguments they were scheduled with.
 *
 * @example
 * ```ts
 * xJet.useFakeTimers();
 * setTimeout(done, 1000);
 * xJet.advanceTimersByTime(1000); // done runs
 * ```
 *
 * @since 1.0.0
 */

export function useFakeTimers(): void {
    now = real.now();
    const global = <Record<string, unknown>> globalThis;
    global.setTimeout = (cb: () => void, delay?: number, ...args: Array<unknown>): number => schedule(cb, delay, false, args);
    global.setInterval = (cb: () => void, delay?: number, ...args: Array<unknown>): number => schedule(cb, delay, true, args);
    global.clearTimeout = global.clearInterval = (id: number): boolean => timers.delete(Number(id));
    Date.now = (): number => now;
}

/**
 * Restores the real timer functions and `Date.now`, and drops every pending fake timer.
 *
 * @example
 * ```ts
 * xJet.useRealTimers();
 * ```
 *
 * @since 1.0.0
 */

export function useRealTimers(): void {
    timers.clear();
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
 * @since 1.0.0
 */

export function clearAllTimers(): void {
    timers.clear();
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
    for (const timer of timers.values()) {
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
    if (timer.interval === null) timers.delete(timer.id);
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
 *
 * @example
 * ```ts
 * xJet.advanceTimersByTime(500);
 * ```
 *
 * @since 1.0.0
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
 * @since 1.0.0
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
 * @since 1.0.0
 */

export function runOnlyPendingTimers(): void {
    const pending = new Set(timers.keys());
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
 * @since 1.0.0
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
 * @since 1.0.0
 */

export async function runOnlyPendingTimersAsync(): Promise<void> {
    const pending = new Set(timers.keys());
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
 * @param check - The check to retry; it passes when it does not throw and returns anything but `false` or `null`
 * @param options - The timeout and the retry interval, `1000` and `20` milliseconds by default
 * @returns The value that the passing check returned
 *
 * @throws Error - The last error of the check, or a timeout error when it only returned falsy values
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
