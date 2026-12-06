/**
 * Imports
 */

import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { matcher, toPosix } from '@components/glob.component';

/**
 * Finds the spec files of a run.
 *
 * @param cwd - The folder to search
 * @param files - The patterns that make a file a spec
 * @param exclude - The patterns of files and folders to skip
 * @param suites - Paths, folders, or globs that narrow the run, empty for every spec
 * @returns The absolute paths of the specs, sorted
 *
 * @remarks
 * Every pattern is matched against the path relative to `cwd`, with forward slashes.
 * An excluded folder is never entered, so `node_modules` costs nothing.
 * A suite entry that names an existing file is taken as it is, even when it does not match `files`,
 * so `xjet src/a.spec.ts` always runs that file.
 *
 * @since 2.0.0
 */

export function discover(cwd: string, files: Array<string | RegExp>, exclude: Array<string | RegExp>, suites: Array<string>): Array<string> {
    const isSpec = matcher(files);
    const isExcluded = matcher(exclude);
    const found: Array<string> = [];

    const walk = (folder: string): void => {
        for (const entry of readdirSync(folder, { withFileTypes: true })) {
            const path = join(folder, entry.name);
            const rel = toPosix(relative(cwd, path));
            if (isExcluded(rel)) continue;
            if (entry.isDirectory()) walk(path);
            else if (entry.isFile() && isSpec(rel)) found.push(path);
        }
    };

    walk(cwd);
    if (suites.length === 0) return found.sort();

    const direct: Array<string> = [];
    const patterns: Array<string> = [];
    for (const suite of suites) {
        const path = resolve(cwd, suite);
        const stat = statSync(path, { throwIfNoEntry: false });
        if (stat?.isFile()) direct.push(path);
        else patterns.push(stat?.isDirectory() ? toPosix(relative(cwd, path)) : suite);
    }

    const narrow = matcher(patterns);
    const selected = found.filter(path => narrow(toPosix(relative(cwd, path))));

    return [ ...new Set([ ...direct, ...selected ]) ].sort();
}
