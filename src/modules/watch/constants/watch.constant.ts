/**
 * The keys that watch mode answers on a terminal, in the order the help lists them.
 *
 * @remarks
 * The same keys as xBuild's watch mode where they mean the same thing,
 * plus `a` and `f`, which choose the specs to run.
 * Ctrl+C also quits, but the help does not list it.
 *
 * @example
 * ```ts
 * WatchKeys[0]; // { key: 'h', describe: 'show this menu' }
 * ```
 *
 * @since 2.0.0
 */

export const WatchKeys = [
    { key: 'h', describe: 'show this menu' },
    { key: 'a', describe: 'run every spec' },
    { key: 'f', describe: 'rerun the failed specs' },
    { key: 'r', describe: 'reload the config and run every spec' },
    { key: 'v', describe: 'toggle verbose' },
    { key: 'c', describe: 'clear the screen' },
    { key: 'q', describe: 'quit' }
] as const;
