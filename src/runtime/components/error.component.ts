/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@events/interfaces/events.interface';

/**
 * Imports
 */

import { serialize } from '@remotex-labs/xjet-expect';

/**
 * Flattens any thrown value into a payload that survives `postMessage`.
 *
 * @param value - The thrown value
 * @returns The name, message, and stack of the value
 *
 * @remarks
 * An error keeps its name, message, and stack.
 * Anything else is thrown as a plain value, so its serialized form becomes the message.
 *
 * @example
 * ```ts
 * toPayload(new TypeError('x')); // { name: 'TypeError', message: 'x', stack: '...' }
 * toPayload('boom');             // { name: 'Error', message: '"boom"' }
 * ```
 *
 * @since 2.0.0
 */

export function toPayload(value: unknown): ErrorPayloadInterface {
    if (value instanceof Error || (value && typeof value === 'object' && 'message' in value && 'stack' in value)) {
        const error = <Error> value;

        return { name: String(error.name ?? 'Error'), message: String(error.message ?? ''), stack: error.stack };
    }

    return { name: 'Error', message: `Thrown value: ${ serialize(value, '').join(' ') }` };
}

/**
 * The error that a test or hook throws when it runs past its timeout.
 *
 * @remarks
 * Its stack is empty on purpose: the reporter shows where the test was declared instead.
 *
 * @since 1.0.0
 */

export class TimeoutError extends Error {
    /**
     * Creates the error for a block and its timeout.
     *
     * @param ms - The timeout in milliseconds
     * @param what - What ran out of time, such as `test` or `beforeEach hook`
     *
     * @since 2.0.0
     */

    constructor(ms: number, what: string) {
        super(`Exceeded the timeout of ${ ms } ms in a ${ what }.`);
        this.name = 'TimeoutError';
        this.stack = `${ this.name }: ${ this.message }`;
    }
}
