/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { RemoteMessageInterface, WorkerEventType } from '@interfaces/events.interface';

/**
 * Encodes an event of a suite as a message for the host.
 *
 * @param suite - The id of the suite that the host gave it
 * @param event - The event
 * @returns The JSON text that a remote environment hands to `dispatch`
 *
 * @example
 * ```ts
 * encodeEvent('a1b2', { kind: 'log', level: 'info', message: 'hi', path: [] });
 * ```
 *
 * @since 2.0.0
 */

export function encodeEvent(suite: string, event: WorkerEventType): string {
    return JSON.stringify(<RemoteMessageInterface> { suite, event });
}

/**
 * Encodes an error that stopped a suite before it could report its own end.
 *
 * @param error - The error, or any thrown value
 * @param suite - The id of the suite
 * @returns The JSON text of a `done` event that fails the suite with the error
 *
 * @remarks
 * A remote server calls it when running the suite code throws,
 * such as for an error at the top level of the spec, so the run does not wait for a suite that already ended.
 *
 * @example
 * ```js
 * try {
 *     await runInSandbox(code);
 * } catch (error) {
 *     dispatch(encodeError(error, suiteId));
 * }
 * ```
 *
 * @since 2.0.0
 */

export function encodeError(error: unknown, suite: string): string {
    // Duck-typed rather than `instanceof Error`, since an error thrown inside a VM context comes from another realm
    const value = <Partial<Error> | undefined> (typeof error === 'object' && error !== null ? error : undefined);
    const payload = typeof value?.message === 'string'
        ? { name: String(value.name ?? 'Error'), message: value.message, stack: value.stack }
        : { name: 'Error', message: String(error) };

    return encodeEvent(suite, { kind: 'done', duration: 0, errors: [ payload ] });
}

/**
 * Decodes a message from a remote environment.
 *
 * @param data - The message, as text or bytes
 * @returns The suite id and the event, or `undefined` when the message is not an xJet event
 *
 * @since 2.0.0
 */

export function decodeMessage(data: string | Uint8Array): RemoteMessageInterface | undefined {
    try {
        const message = <RemoteMessageInterface> JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data));

        return typeof message?.suite === 'string' && typeof message.event?.kind === 'string' ? message : undefined;
    } catch {
        return undefined;
    }
}
