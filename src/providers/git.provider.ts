/**
 * Imports
 */

import { resolve } from 'path';
import { execFileSync } from 'child_process';

/**
 * Lists the files that changed in the git repository of a folder.
 *
 * @param since - The ref to compare with, `HEAD` by default, which counts only the uncommitted changes
 * @param cwd - A folder inside the repository, the working directory by default
 * @returns The absolute paths of the changed files
 *
 * @throws Error - When git is missing, the folder is not in a repository, or the ref does not exist
 *
 * @remarks
 * The changes are the files that differ between the ref and the working tree, staged or not,
 * and the untracked files that `.gitignore` does not leave out.
 * Git names them relative to the root of the repository, so each path is resolved from there.
 *
 * @example
 * ```ts
 * changedFiles();       // new Set([ '/app/src/parser.ts' ]), the uncommitted changes
 * changedFiles('main'); // the commits after main as well
 * ```
 *
 * @since 2.0.0
 */

export function changedFiles(since: string = 'HEAD', cwd: string = process.cwd()): Set<string> {
    const git = (...args: Array<string>): Array<string> => {
        try {
            return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: [ 'ignore', 'pipe', 'pipe' ] }).split('\n').filter(Boolean);
        } catch (error) {
            throw new Error(`Changed files need git: ${ String((<{ stderr?: string }> error).stderr || (<Error> error).message).trim() }`);
        }
    };

    const [ root ] = git('rev-parse', '--show-toplevel');
    const files = [ ...git('diff', '--name-only', since, '--'), ...git('ls-files', '--others', '--exclude-standard', '--full-name') ];

    return new Set(files.map(file => resolve(root, file)));
}
