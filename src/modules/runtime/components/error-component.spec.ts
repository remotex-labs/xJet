/**
 * Imports
 */

import { runInNewContext } from 'vm';
import { timeoutError, toPayload } from '@runtime/components/error.component';

/**
 * Tests
 */

describe('toPayload', () => {
    test('should keep the name, message, and stack of an error', () => {
        const error = new TypeError('bad');

        expect(toPayload(error)).toEqual({ name: 'TypeError', message: 'bad', stack: error.stack });
    });

    test('should read an error from another realm, which fails instanceof Error', () => {
        expect(toPayload(runInNewContext('new RangeError("far")'))).toMatchObject({ name: 'RangeError', message: 'far' });
    });

    test('should serialize a thrown value that is not an error', () => {
        expect(toPayload('oops')).toEqual({ name: 'Error', message: 'Thrown value: "oops"', stack: '' });
    });
});

describe('timeoutError', () => {
    test('should name the timeout and what ran out of time, without a stack', () => {
        expect(timeoutError(50, 'beforeEach hook')).toMatchObject({ name: 'TimeoutError', message: 'Exceeded the timeout of 50 ms in a beforeEach hook.', stack: '' });
    });
});
