/**
 * Imports
 */

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Tells whether a module is the script that Node.js was started with, the ES module form of `require.main === module`.
 *
 * @param url - The `import.meta.url` of the module
 * @param script - The script that Node.js runs, `process.argv[1]` by default
 * @returns `true` when the module runs as the command, `false` when another module imported it
 *
 * @remarks
 * Both paths are resolved through their links, since a package manager starts a command through a link
 * in `node_modules/.bin`, so the script path and the module path differ even when they name the same file.
 * A path that cannot be resolved, such as for code run from a string, is never the command.
 *
 * @example
 * ```ts
 * isMainModule(import.meta.url); // true under the xjet command, false when imported
 * ```
 *
 * @since 2.0.0
 */

export function isMainModule(url: string, script: string | undefined = process.argv[1]): boolean {
    if (!script) return false;

    try {
        return realpathSync(fileURLToPath(url)) === realpathSync(script);
    } catch {
        return false;
    }
}
