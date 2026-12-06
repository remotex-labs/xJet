/**
 * Imports
 */

import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

/**
 * Converts a path to forward slashes, the form that every pattern is matched against.
 *
 * @param path - The path
 * @returns The path with `/` separators
 *
 * @since 2.0.0
 */

export function toPosix(path: string): string {
    return sep === '/' ? path : path.split(sep).join('/');
}

/**
 * Checks whether a string uses glob syntax.
 *
 * @param value - The string
 * @returns `true` when it contains `*`, `?`, `[...]`, or `{...}`
 *
 * @since 1.0.0
 */

export function isGlob(value: string): boolean {
    return /[*?[\]{}]/.test(value);
}

/**
 * Compiles a glob into an anchored regular expression over a relative POSIX path.
 *
 * @param glob - The glob, such as `src/**\/*.spec.ts`
 * @returns The regular expression
 *
 * @remarks
 * `**` matches any number of folders, `*` any characters except `/`, `?` one character,
 * `[abc]` a character class, and `{a,b}` either alternative.
 * A leading `./` is ignored.
 *
 * @example
 * ```ts
 * compileGlob('**\/*.spec.ts').test('src/a.spec.ts'); // true
 * ```
 *
 * @since 1.0.0
 */

export function compileGlob(glob: string): RegExp {
    let source = '';
    const pattern = glob.replace(/^\.\//, '');

    for (let i = 0; i < pattern.length; i++) {
        const char = pattern[i];
        if (char === '*' && pattern[i + 1] === '*') {
            const slash = pattern[i + 2] === '/';
            source += slash ? '(?:.*/)?' : '.*';
            i += slash ? 2 : 1;
        } else if (char === '*') source += '[^/]*';
        else if (char === '?') source += '[^/]';
        else if (char === '[') {
            const end = pattern.indexOf(']', i);
            source += end === -1 ? '\\[' : `[${ pattern.slice(i + 1, end) }]`;
            if (end !== -1) i = end;
        } else if (char === '{') {
            const end = pattern.indexOf('}', i);
            if (end === -1) source += '\\{';
            else {
                source += `(?:${ pattern.slice(i + 1, end).split(',').map(escape).join('|') })`;
                i = end;
            }
        } else source += escape(char);
    }

    return new RegExp(`^${ source }$`);
}

/**
 * Escapes the characters that a regular expression treats as syntax.
 *
 * @param text - The literal text
 * @returns The escaped text
 *
 * @since 2.0.0
 */

function escape(text: string): string {
    return text.replace(/[.+^$()|[\]\\]/g, '\\$&');
}

/**
 * Compiles a list of globs and regular expressions into one test.
 *
 * @param patterns - Globs, literal relative paths, or regular expressions
 * @returns A function that tells whether a relative POSIX path matches any of them
 *
 * @remarks
 * A regular expression is tested as it is, a glob through {@link compileGlob},
 * and any other string matches the same relative path, or anything inside it when it names a folder.
 *
 * @since 2.0.0
 */

export function matcher(patterns: Array<string | RegExp>): (path: string) => boolean {
    const tests = patterns.map(pattern => {
        if (pattern instanceof RegExp) return (path: string): boolean => pattern.test(path);
        if (isGlob(pattern)) {
            const regex = compileGlob(pattern);

            return (path: string): boolean => regex.test(path);
        }

        const literal = toPosix(pattern).replace(/^\.\//, '').replace(/\/$/, '');

        return (path: string): boolean => path === literal || path.startsWith(`${ literal }/`);
    });

    return (path: string): boolean => tests.some(test => test(path));
}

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
