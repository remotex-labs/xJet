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

    test('should keep both values of a failed comparison, serialized as expect prints them', () => {
        const error = Object.assign(new Error('differ'), { matcherResult: { expected: { a: 2 }, received: { a: 1 } } });

        expect(toPayload(error)).toMatchObject({ expected: 'Object {\n  a: 2\n}', actual: 'Object {\n  a: 1\n}' });
    });

    test('should leave out the values of a matcher that compared none', () => {
        expect('expected' in toPayload(Object.assign(new Error('no'), { matcherResult: { received: [ 1 ] } }))).toBe(false);
    });

    test('should list the cause chain depth first, then the errors of an AggregateError', () => {
        const root = new Error('root');
        const error = new AggregateError([ new TypeError('first'), 'second' ], 'many', { cause: new Error('outer', { cause: root }) });

        expect(toPayload(error).causes!.map(cause => cause.message)).toEqual([ 'outer', 'root', 'first', 'Thrown value: "second"' ]);
    });

    test('should stop at a cause that it already listed', () => {
        const error: Error = new Error('a');
        error.cause = new Error('b', { cause: error });

        expect(toPayload(error).causes!.map(cause => cause.message)).toEqual([ 'b' ]);
    });
});

describe('timeoutError', () => {
    test('should name the timeout and what ran out of time, without a stack', () => {
        expect(timeoutError(50, 'beforeEach hook')).toMatchObject({ name: 'TimeoutError', message: 'Exceeded the timeout of 50 ms in a beforeEach hook.', stack: '' });
    });
});
