/**
 * One timer scheduled on the virtual clock of the fake timers.
 *
 * @remarks
 * The fake `setTimeout` and `setInterval` create one entry for each call, keyed by its id.
 * A one-shot timer leaves the schedule when it fires,
 * and an interval timer moves its `time` forward by `interval` instead.
 *
 * @example
 * ```ts
 * const timer: FakeTimerInterface = { id: 1, time: 1000, args: [], callback: done, interval: null };
 * ```
 *
 * @since 2.0.0
 */

export interface FakeTimerInterface {
    /**
     * The id of the timer, which the handle from `setTimeout` or `setInterval` converts to.
     *
     * @example
     * ```ts
     * timer.id; // 1
     * ```
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The virtual time at which the timer fires next, in milliseconds.
     *
     * @example
     * ```ts
     * timer.time; // 1000
     * ```
     *
     * @since 2.0.0
     */

    time: number;

    /**
     * The arguments that the callback receives.
     *
     * @example
     * ```ts
     * timer.args; // [ 'a', 1 ]
     * ```
     *
     * @since 2.0.0
     */

    args: Array<unknown>;

    /**
     * The function that the timer calls when it fires.
     *
     * @example
     * ```ts
     * const { callback, args } = timer;
     * callback(...args); // runs the scheduled function
     * ```
     *
     * @since 2.0.0
     */

    callback: (...args: Array<unknown>) => void;

    /**
     * The repeat interval of an interval timer, or `null` for a one-shot timer.
     *
     * @remarks
     * An interval is at least `1` millisecond, so a zero delay cannot fire the same timer forever at one instant.
     *
     * @example
     * ```ts
     * timer.interval; // null
     * ```
     *
     * @since 2.0.0
     */

    interval: number | null;
}

/**
 * The options of `xJet.waitFor`.
 *
 * @remarks
 * Both durations are real milliseconds, so fake timers do not affect them.
 *
 * @example
 * ```ts
 * await xJet.waitFor(() => ready, { timeout: 5000, interval: 100 });
 * ```
 *
 * @since 2.0.0
 */

export interface WaitForOptionsInterface {
    /**
     * The milliseconds to keep retrying, `1000` by default.
     *
     * @example
     * ```ts
     * await xJet.waitFor(() => ready, { timeout: 5000 }); // retries for 5 seconds
     * ```
     *
     * @since 2.0.0
     */

    timeout?: number;

    /**
     * The milliseconds between two tries, `20` by default.
     *
     * @example
     * ```ts
     * await xJet.waitFor(() => ready, { interval: 100 }); // tries 10 times a second
     * ```
     *
     * @since 2.0.0
     */

    interval?: number;
}
