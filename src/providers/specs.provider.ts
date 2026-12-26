/**
 * Imports
 */

import { join } from 'path';
import { collectFiles } from '@remotex-labs/xglob/node';

/**
 * Finds the spec files of a project.
 *
 * @param files - The globs that make a file a spec, `config.files`
 * @param paths - The pattern of the paths typed on the command line, `config.paths`, every file when absent
 * @param root - The folder to search, the working directory by default
 * @returns The absolute paths of the specs, sorted
 *
 * @remarks
 * The walk is the one of xGlob's `collectFiles`, which skips the names that start with a dot, such as `.git`.
 * Every `node_modules` is left out, even when a glob of the project would match inside it.
 * The globs and `paths` match the path relative to `root`, with forward slashes.
 *
 * @example
 * ```ts
 * specsProvider([ '**' ], /^src(?:\/.*)?$/, '/app'); // [ '/app/src/a.spec.ts' ]
 * ```
 *
 * @since 2.0.0
 */

export function specsProvider(files: Array<string>, paths: RegExp = /.*/, root: string = process.cwd()): Array<string> {
    return collectFiles(root, [ ...files, '!**/node_modules/**' ])
        .filter(path => paths.test(path))
        .map(path => join(root, path))
        .sort();
}
