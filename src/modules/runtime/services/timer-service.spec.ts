/**
 * Imports
 */

import { runOnlyPendingTimersAsync, useFakeTimers, useRealTimers, waitFor } from '@runtime/services/timer.service';
import { advanceTimersByTime, advanceTimersByTimeAsync, clearAllTimers, real } from '@runtime/services/timer.service';
import { flushPromises, runAllTimers, runAllTimersAsync, runOnlyPendingTimers } from '@runtime/services/timer.service';

/**
 * Tests
 */

afterEach(() => {
    useRealTimers();
});

describe('real', () => {
    test('should keep the timer functions from before any fake was installed', () => {
        useFakeTimers();

        expect(real.setTimeout).not.toBe(globalThis.setTimeout);
        expect(real.now).not.toBe(Date.now);
    });
});

describe('useFakeTimers', () => {
    test('should hold setTimeout callbacks until the clock reaches them', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(callback, 100, 'a', 'b');

        advanceTimersByTime(99);
        expect(callback).not.toHaveBeenCalled();

        advanceTimersByTime(1);
        expect(callback).toHaveBeenCalledWith('a', 'b');
    });

    test('should start the fake clock at the real time and move Date.now with it', () => {
        const before = real.now();
        useFakeTimers();
        const start = Date.now();

        expect(start).toBeGreaterThanOrEqual(before);
        advanceTimersByTime(1000);
        expect(Date.now()).toBe(start + 1000);
    });

    test('should repeat setInterval until it is cleared', () => {
        useFakeTimers();
        const callback = xJet.fn();
        const id = setInterval(callback, 10);

        advanceTimersByTime(35);
        expect(callback).toHaveBeenCalledTimes(3);

        clearInterval(id);
        advanceTimersByTime(100);
        expect(callback).toHaveBeenCalledTimes(3);
    });

    test('should drop a timeout that clearTimeout cancels', () => {
        useFakeTimers();
        const callback = xJet.fn();
        clearTimeout(setTimeout(callback, 5));

        advanceTimersByTime(10);
        expect(callback).not.toHaveBeenCalled();
    });

    test('should treat a negative or missing delay as zero', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(callback, -5);
        setTimeout(callback);

        advanceTimersByTime(0);
        expect(callback).toHaveBeenCalledTimes(2);
    });
});

describe('useRealTimers', () => {
    test('should restore the real functions and drop pending fake timers', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(callback, 1);
        useRealTimers();

        expect(globalThis.setTimeout).toBe(real.setTimeout);
        expect(globalThis.setInterval).toBe(real.setInterval);
        expect(Date.now).toBe(real.now);

        useFakeTimers();
        runAllTimers();
        expect(callback).not.toHaveBeenCalled();
    });
});

describe('clearAllTimers', () => {
    test('should drop every pending timer without running it', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(callback, 1);
        setInterval(callback, 1);
        clearAllTimers();

        runAllTimers();
        expect(callback).not.toHaveBeenCalled();
    });
});

describe('advanceTimersByTime', () => {
    test('should run timers in time order, then in scheduling order', () => {
        useFakeTimers();
        const order: Array<string> = [];
        setTimeout(() => order.push('late'), 20);
        setTimeout(() => order.push('first'), 10);
        setTimeout(() => order.push('second'), 10);

        advanceTimersByTime(20);
        expect(order).toEqual([ 'first', 'second', 'late' ]);
    });

    test('should run timers that callbacks schedule inside the same window', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(() => setTimeout(callback, 5), 5);

        advanceTimersByTime(10);
        expect(callback).toHaveBeenCalledTimes(1);
    });

    test('should show each callback the clock at its own time', () => {
        useFakeTimers();
        const start = Date.now();
        const seen: Array<number> = [];
        setTimeout(() => seen.push(Date.now() - start), 30);

        advanceTimersByTime(100);
        expect(seen).toEqual([ 30 ]);
        expect(Date.now() - start).toBe(100);
    });
});

describe('runAllTimers', () => {
    test('should run every timer, including the ones that callbacks schedule', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(() => setTimeout(callback, 1000), 1000);

        runAllTimers();
        expect(callback).toHaveBeenCalledTimes(1);
    });

    test('should throw for an interval that never stops', () => {
        useFakeTimers();
        setInterval(() => undefined, 1);

        expect(() => runAllTimers()).toThrow('runAllTimers ran 100000 timers, an interval probably never stops.');
    });

    test('should let an interval that clears itself stop', () => {
        useFakeTimers();
        let count = 0;
        const id = setInterval(() => {
            if (++count === 3) clearInterval(id);
        }, 5);

        runAllTimers();
        expect(count).toBe(3);
    });
});

describe('runOnlyPendingTimers', () => {
    test('should run the pending timers but not the ones their callbacks schedule', () => {
        useFakeTimers();
        const outer = xJet.fn(() => setTimeout(inner, 1));
        const inner = xJet.fn();
        setTimeout(outer, 10);

        runOnlyPendingTimers();
        expect(outer).toHaveBeenCalledTimes(1);
        expect(inner).not.toHaveBeenCalled();

        runOnlyPendingTimers();
        expect(inner).toHaveBeenCalledTimes(1);
    });

    test('should run a pending interval once', () => {
        useFakeTimers();
        const callback = xJet.fn();
        setInterval(callback, 10);

        runOnlyPendingTimers();
        expect(callback).toHaveBeenCalledTimes(1);
    });
});

describe('flushPromises', () => {
    test('should let settled promise callbacks run while fake timers are installed', async () => {
        useFakeTimers();
        let done = false;
        Promise.resolve().then(() => Promise.resolve()).then(() => {
            done = true;
        });

        await flushPromises();
        expect(done).toBe(true);
    });
});

describe('advanceTimersByTimeAsync', () => {
    test('should leave a timer that async work schedules out of a sync advance', async () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(async () => {
            await Promise.resolve();
            setTimeout(callback, 5);
        }, 5);

        advanceTimersByTime(10);
        await flushPromises();
        advanceTimersByTime(4);

        expect(callback).not.toHaveBeenCalled();
    });

    test('should let promises settle between timers so chained timers fall in the window', async () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(async () => {
            await Promise.resolve();
            setTimeout(callback, 5);
        }, 5);

        await advanceTimersByTimeAsync(10);
        expect(callback).toHaveBeenCalledTimes(1);
    });
});

describe('runAllTimersAsync', () => {
    test('should run timers that async callbacks schedule', async () => {
        useFakeTimers();
        const callback = xJet.fn();
        setTimeout(async () => {
            await Promise.resolve();
            setTimeout(callback, 100);
        }, 100);

        await runAllTimersAsync();
        expect(callback).toHaveBeenCalledTimes(1);
    });

    test('should reject for an interval that never stops', async () => {
        useFakeTimers();
        setInterval(() => undefined, 1);

        await expect(runAllTimersAsync()).rejects.toThrow('runAllTimersAsync ran 100000 timers');
    }, 30_000);
});

describe('runOnlyPendingTimersAsync', () => {
    test('should run only the pending timers and flush promises after each', async () => {
        useFakeTimers();
        const settled = xJet.fn();
        const inner = xJet.fn();
        setTimeout(async () => {
            await Promise.resolve();
            settled();
            setTimeout(inner, 1);
        }, 1);

        await runOnlyPendingTimersAsync();
        expect(settled).toHaveBeenCalledTimes(1);
        expect(inner).not.toHaveBeenCalled();
    });
});

describe('waitFor', () => {
    test('should resolve with the first value that passes', async () => {
        let tries = 0;

        await expect(waitFor(() => ++tries >= 3 && tries, { interval: 1 })).resolves.toBe(3);
    });

    test('should retry a check that throws until it stops throwing', async () => {
        let tries = 0;
        const result = await waitFor(() => {
            if (++tries < 3) throw new Error('not yet');

            return 'ok';
        }, { interval: 1 });

        expect(result).toBe('ok');
    });

    test('should pass a check that returns undefined', async () => {
        await expect(waitFor(() => undefined)).resolves.toBeUndefined();
    });

    test('should rethrow the last error when the timeout runs out', async () => {
        await expect(waitFor(() => {
            throw new Error('still broken');
        }, { timeout: 30, interval: 5 })).rejects.toThrow('still broken');
    });

    test('should throw a timeout error when the check only returned false', async () => {
        await expect(waitFor(() => false, { timeout: 30, interval: 5 })).rejects.toThrow('waitFor timed out after 30 ms.');
    });

    test('should keep retrying on the real clock while fake timers are installed', async () => {
        useFakeTimers();
        const start = real.now();

        await expect(waitFor(() => real.now() - start >= 20, { interval: 2 })).resolves.toBe(true);
    });
});
