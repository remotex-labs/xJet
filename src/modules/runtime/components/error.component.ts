/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@components/interfaces/protocol-component.interface';

/**
 * Imports
 */

import { serialize } from '@remotex-labs/xjet-expect';

/**
 * Turns anything that a test threw into the error of the protocol.
 *
 * @param value - The thrown value
 * @returns The name, message, and stack of the error
 *
 * @remarks
 * An error from another realm, such as a VM context, fails `instanceof Error`,
 * so any object with a `message` counts as an error.
 * A thrown value that is not an error, such as a string, becomes its serialized form.
 *
 * @example
 * ```ts
 * toPayload(new TypeError('bad')); // { name: 'TypeError', message: 'bad', stack: 'TypeError: bad\n    at ...' }
 * toPayload('oops');               // { name: 'Error', message: 'Thrown value: "oops"', stack: '' }
 * ```
 *
 * @since 2.0.0
 */

export function toPayload(value: unknown): ErrorPayloadInterface {
    const error = <Partial<Error> | undefined> (value && typeof value === 'object' ? value : undefined);
    if (typeof error?.message === 'string') {
        return { name: String(error.name ?? 'Error'), message: error.message, stack: String(error.stack ?? '') };
    }

    return { name: 'Error', message: `Thrown value: ${ serialize(value, '').join(' ') }`, stack: '' };
}

/**
 * Builds the error of a test or hook that ran past its timeout.
 *
 * @param ms - The timeout, in milliseconds
 * @param what - What ran out of time, such as `test` or `beforeEach hook`
 * @returns The error, without a stack, since the stack of a timer says nothing about the test
 *
 * @remarks
 * The error is named `TimeoutError`.
 * The location of the test is in its `start` event, so the error needs no frames of its own.
 *
 * @example
 * ```ts
 * timeoutError(5000, 'test').message; // 'Exceeded the timeout of 5000 ms in a test.'
 * ```
 *
 * @since 2.0.0
 */

export function timeoutError(ms: number, what: string): Error {
    const error = new Error(`Exceeded the timeout of ${ ms } ms in a ${ what }.`);
    error.name = 'TimeoutError';
    error.stack = '';

    return error;
}
