/**
 * One timer scheduled on the virtual clock of the fake timers.
 *
 * @since 2.0.0
 */

export interface FakeTimerInterface {
    /**
     * The id that `setTimeout` or `setInterval` returned.
     *
     * @since 2.0.0
     */

    id: number;

    /**
     * The virtual time at which the timer fires next.
     *
     * @since 2.0.0
     */

    time: number;

    /**
     * The arguments that the callback receives.
     *
     * @since 2.0.0
     */

    args: Array<unknown>;

    /**
     * The function to call.
     *
     * @since 2.0.0
     */

    callback: (...args: Array<unknown>) => void;

    /**
     * The repeat interval of an interval timer, or `null` for a one-shot timer.
     *
     * @since 2.0.0
     */

    interval: number | null;
}

/**
 * The options of `xJet.waitFor`.
 *
 * @since 2.0.0
 */

export interface WaitForOptionsInterface {
    /**
     * The milliseconds to keep retrying, `1000` by default.
     *
     * @since 2.0.0
     */

    timeout?: number;

    /**
     * The milliseconds between two tries, `20` by default.
     *
     * @since 2.0.0
     */

    interval?: number;
}
