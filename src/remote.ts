/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { WorkerEventType, WorkerOptionsInterface } from '@interfaces/events.interface';

/**
 * Imports
 */

import { serialize } from '@remotex-labs/xjet-expect';
import { encodeEvent } from '@components/protocol.component';
import { executeSuite, installGlobals } from '@runtime/bootstrap';

/**
 * What the host writes before this runtime in a dispatched suite.
 *
 * @since 2.0.0
 */

interface RemoteSetupInterface {
    suite: string;
    options: WorkerOptionsInterface;
    run?: () => Promise<void>;
}

/**
 * The globals that the remote environment and the prelude provide.
 *
 * @since 2.0.0
 */

const scope = <typeof globalThis & { __xJetRemote: RemoteSetupInterface; dispatch?: (data: string) => unknown }> globalThis;
const setup = scope.__xJetRemote;

/**
 * Sends an event to the host through the environment's `dispatch`.
 *
 * @param event - The event
 *
 * @throws Error - When the environment does not define `dispatch`
 *
 * @since 2.0.0
 */

function emit(event: WorkerEventType): void {
    if (typeof scope.dispatch !== 'function') throw new Error('The remote environment must define a global dispatch(data) function.');
    scope.dispatch(encodeEvent(setup.suite, event));
}

/**
 * Formats log arguments the way `console.log` does, without depending on Node.js.
 *
 * @param args - The arguments of the log call
 * @returns One line of text
 *
 * @since 2.0.0
 */

function format(...args: Array<unknown>): string {
    let rest = args;
    let head = '';
    if (typeof args[0] === 'string' && args[0].includes('%')) {
        let index = 1;
        head = args[0].replace(/%[sdifjoO%]/g, token => {
            if (token === '%%') return '%';
            if (index >= args.length) return token;
            const value = args[index++];

            return token === '%s' ? String(value) : token === '%d' || token === '%i' || token === '%f' ? String(Number(value)) : show(value);
        });
        rest = args.slice(index);
    } else if (args.length) {
        head = show(args[0]);
        rest = args.slice(1);
    }

    return [ head, ...rest.map(show) ].join(' ');
}

/**
 * Shows one value of a log line.
 *
 * @param value - The value
 * @returns Strings as they are, anything else serialized
 *
 * @since 2.0.0
 */

function show(value: unknown): string {
    return typeof value === 'string' ? value : serialize(value, '').join(' ');
}

installGlobals(setup.options, emit, format, {
    module: { exports: {} },
    __filename: setup.options.source,
    __dirname: setup.options.source.replace(/[\\/][^\\/]*$/, ''),
    __xJetUrl: `file://${ setup.options.source }`
});

setup.run = (): Promise<void> => executeSuite(setup.options, emit, () => undefined);
