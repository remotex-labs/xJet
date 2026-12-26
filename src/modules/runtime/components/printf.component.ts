/**
 * Imports
 */

import { serialize } from '@remotex-labs/xjet-expect';

/**
 * Shows a value in a test name or a log message.
 *
 * @param value - The value to show
 * @returns The value itself for a string, and its serialized form on one line for anything else
 *
 * @remarks
 * A string stays unquoted, so a name template reads naturally.
 * Every other value goes through the `serialize` of `@remotex-labs/xjet-expect`,
 * with its lines joined by spaces.
 *
 * @example
 * ```ts
 * show('a');      // 'a'
 * show([ 1, 2 ]); // the serialized array on one line
 * ```
 *
 * @since 2.0.0
 */

function show(value: unknown): string {
    return typeof value === 'string' ? value : serialize(value, '').join(' ');
}

/**
 * Builds the name of one `.each` case.
 *
 * @param name - The name template of the test
 * @param args - The arguments of the case
 * @param index - The position of the case, from 0
 * @returns The name of the case
 *
 * @remarks
 * `$name` and `$a.b` read a key of the first argument, as the rows of a tagged template table give it,
 * and `$#` is the index of the case.
 * A key that the case does not have stays as it was written.
 * The `printf` tokens `%s`, `%d`, `%i`, `%f`, `%j`, `%o`, and `%p` take the arguments in order,
 * `%#` is the index, and `%%` is a percent sign.
 *
 * @example
 * ```ts
 * printf('adds $a and $b', [ { a: 1, b: 2 } ], 0); // 'adds 1 and 2'
 * printf('case %# is %s', [ 'x' ], 3);             // 'case 3 is x'
 * ```
 *
 * @since 2.0.0
 */

export function printf(name: string, args: Array<unknown>, index: number): string {
    const row = args[0];
    let next = 0;

    return name
        .replace(/\$(#|[\w.]+)/g, (token, path: string) => {
            if (path === '#') return String(index);
            const value = path.split('.').reduce<unknown>((at, key) => (at && typeof at === 'object' ? (<Record<string, unknown>> at)[key] : undefined), row);

            return value === undefined ? token : show(value);
        })
        .replace(/%([sdifjop#%])/g, (_, token: string) => {
            if (token === '%') return '%';
            if (token === '#') return String(index);
            const value = args[next++];
            if (token === 's') return String(value);
            if (token === 'i') return String(Math.trunc(Number(value)));
            if (token === 'd' || token === 'f') return String(Number(value));

            return token === 'j' ? JSON.stringify(value) : show(value);
        });
}

/**
 * Formats the arguments of a console call into one message, as Node.js `util.format` does.
 *
 * @param args - The arguments of the call
 * @returns The message
 *
 * @remarks
 * A first argument with `%` tokens takes the next arguments into those tokens,
 * and every argument that is left follows it, separated by spaces.
 * A token without an argument left stays as it was written.
 * A call without arguments gives an empty message.
 *
 * @example
 * ```ts
 * format('a %s', 'b', { c: 1 }); // 'a b Object { c: 1 }'
 * ```
 *
 * @since 2.0.0
 */

export function format(...args: Array<unknown>): string {
    if (args.length === 0) return '';
    let next = 1;
    const head = typeof args[0] === 'string'
        ? args[0].replace(/%[sdifjoO%]/g, token => {
            if (token === '%%') return '%';
            if (next >= args.length) return token;
            const value = args[next++];

            return token === '%s' ? String(value) : 'dif'.includes(token[1]) ? String(Number(value)) : show(value);
        })
        : show(args[0]);

    return [ head, ...args.slice(next).map(show) ].join(' ');
}
