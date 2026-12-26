/**
 * The error that the mocking functions throw when a call is misused, such as a spy on a missing property.
 *
 * @remarks
 * Its name is `xJetExecutionError`, which sets it apart from an error that the code under test throws.
 * It serializes to JSON with its name, message, and stack, which a plain `Error` leaves out.
 *
 * @example
 * ```ts
 * const error = new ExecutionError('Target must be an object or function');
 *
 * error.name;            // 'xJetExecutionError'
 * JSON.stringify(error); // '{"name":"xJetExecutionError","stack":"...","message":"Target must be..."}'
 * ```
 *
 * @since 1.0.0
 */

export class ExecutionError extends Error {

    /**
     * Creates the error with its message.
     *
     * @param message - The description of what went wrong
     *
     * @remarks
     * It calls the `Error` constructor with the message, then sets the name to `xJetExecutionError`.
     *
     * @example
     * ```ts
     * new ExecutionError('Spied property/method key is required').message; // 'Spied property/method key is required'
     * ```
     *
     * @since 1.0.0
     */

    constructor(message: string) {
        super(message);

        // Assign the name of the error
        this.name = 'xJetExecutionError';
    }

    /**
     * Converts the error to a plain object for `JSON.stringify`.
     *
     * @returns The truthy own enumerable properties of the error, with its name, stack, and message
     *
     * @remarks
     * The name, message, and stack of an `Error` are not enumerable, so `JSON.stringify` leaves them out by default.
     * This copies every own enumerable property with a truthy value, then sets those three.
     *
     * @example
     * ```ts
     * const error = Object.assign(new ExecutionError('bad'), { code: 'ERR_MOCK' });
     * error.toJSON(); // { code: 'ERR_MOCK', name: 'xJetExecutionError', stack: '...', message: 'bad' }
     * ```
     *
     * @since 1.0.0
     */

    toJSON(): Record<string, unknown> {
        const json: Record<string, unknown> = {};

        for (const key of Object.keys(this)) {
            const value = this[key as keyof this];
            if(value) json[key] = value;
        }

        json.name = this.name;
        json.stack = this.stack;
        json.message = this.message;

        return json;
    }
}
