/**
 * Imports
 */

import { isAbsolute, relative } from 'path';
import { COVERAGE_REPORTERS } from '@constants/coverage.constant';
import { globToRegExp, isGlob, toPosix } from '@remotex-labs/xglob';

/**
 * Keeps the last value of a flag that was typed more than once.
 *
 * @param value - The value of the flag, or every value when it was repeated
 * @returns The last value
 *
 * @remarks
 * yargs gathers a repeated flag into an array, so `-t 200 -t 300` would reach the run as `[ '200', '300' ]`.
 * The last one wins, as in most command lines, so a flag added at the end of a script overrides the one before it.
 *
 * @example
 * ```ts
 * last('json');             // 'json'
 * last([ 'json', 'junit' ]); // 'junit'
 * ```
 *
 * @since 2.0.0
 */

export function last(value: string | Array<string>): string {
    return Array.isArray(value) ? value[value.length - 1] : value;
}

/**
 * Reads a whole number no smaller than a minimum.
 *
 * @param value - The value that was typed, the last one when the flag was repeated
 * @param name - The flag name, for the message
 * @param min - The smallest value that the flag accepts
 * @returns The number
 *
 * @throws Error - When the value is empty, not a whole number, or below `min`, with the value that was typed
 *
 * @remarks
 * The flags that take a number are declared as strings and read here,
 * so a value that is not a whole number fails the parse with the value that was typed, instead of reaching the run.
 *
 * @example
 * ```ts
 * toInteger('4', 'parallel', 1); // 4
 * toInteger('0', 'parallel', 1); // throws: --parallel expects a whole number of at least 1, received "0".
 * ```
 *
 * @since 2.0.0
 */

export function toInteger(value: string | Array<string>, name: string, min: number): number {
    const text = last(value);
    const parsed = Number(text);
    if (text === '' || !Number.isInteger(parsed) || parsed < min) {
        throw new Error(`--${ name } expects a whole number of at least ${ min }, received "${ text }".`);
    }

    return parsed;
}

/**
 * Parses a JSON object.
 *
 * @param value - The value that was typed, the last one when the flag was repeated
 * @param name - The flag name, for the message
 * @returns The object
 *
 * @throws Error - When the value is not JSON or not a plain object, with the value that was typed
 *
 * @remarks
 * A value that is not JSON, or JSON that is not an object, such as `5`, fails the parse with the value that was typed.
 *
 * @example
 * ```ts
 * toJsonObject('{"global":{"lines":80}}', 'coverageThreshold'); // { global: { lines: 80 } }
 * ```
 *
 * @since 2.0.0
 */

export function toJsonObject(value: string | Array<string>, name: string): Record<string, unknown> {
    const text = last(value);
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        // Not JSON, so the check below rejects it
    }

    if (parsed?.constructor !== Object) throw new Error(`--${ name } expects a JSON object, received "${ text }".`);

    return <Record<string, unknown>> parsed;
}

/**
 * Compiles the values of `--filter` into one regular expression that matches when any of them does.
 *
 * @param values - The regular expressions as they were typed
 * @returns The regular expression
 *
 * @throws Error - When a value is not a valid regular expression, with the value that was typed
 *
 * @remarks
 * Each value is checked on its own, so the message names the one that is broken.
 *
 * @example
 * ```ts
 * const filter = toFilter([ 'parser', 'reads \\d' ]);
 *
 * filter.test('parser > skips'); // true
 * toFilter([ '(' ]);             // throws: --filter expects a regular expression, received "(".
 * ```
 *
 * @since 2.0.0
 */

export function toFilter(values: Array<string>): RegExp {
    for (const value of values) {
        try {
            new RegExp(value);
        } catch {
            throw new Error(`--filter expects a regular expression, received "${ value }".`);
        }
    }

    return new RegExp(values.map(value => `(?:${ value })`).join('|'));
}

/**
 * Reads the values of `--exact` as name paths.
 *
 * @param values - The full names as they were typed
 * @returns One path of names for each value, outermost describe first
 *
 * @remarks
 * A value that is a JSON array is the path itself, which is how to name a test whose name holds ` > `.
 * Any other value is a full name, split on ` > `.
 *
 * @example
 * ```ts
 * toNamePaths([ 'parser > reads %d' ]);  // [ [ 'parser', 'reads %d' ] ]
 * toNamePaths([ '["parser","a > b"]' ]); // [ [ 'parser', 'a > b' ] ]
 * ```
 *
 * @since 2.0.0
 */

export function toNamePaths(values: Array<string>): Array<Array<string>> {
    return values.map(value => {
        if (value.startsWith('[')) {
            try {
                const path: unknown = JSON.parse(value);
                if (Array.isArray(path)) return path.map(String);
            } catch {
                // Not JSON, so the brackets are part of the name
            }
        }

        return value.split(' > ');
    });
}

/**
 * The form of a coverage reporter that the command line or a config file gives, a name or `[ name, options ]`.
 *
 * @since 2.0.0
 */

type ReporterEntryType = string | [ string, object ];

/**
 * Reads the coverage reporters, given apart or joined by commas.
 *
 * @param values - The values that follow `--coverageReporters`, or the reporters of a config file
 * @returns The reporters in the order given, with a repeated name kept once
 *
 * @throws Error - When a name is not a reporter, with the names that xJet-coverage writes
 *
 * @remarks
 * `--cr html text` and `--cr html,text` read the same, so a list copied from a config file works as it is.
 * A config file may also give a reporter as `[ name, options ]`, which keeps its options and is checked by its name.
 * The flag takes every value after it, so a spec path typed after the reporters fails here.
 * The message says to put the paths first, or after `--`.
 *
 * @example
 * ```ts
 * toCoverageReporters([ 'html,text', 'lcov' ]); // [ 'html', 'text', 'lcov' ]
 * toCoverageReporters([ 'src' ]);               // throws: Unknown coverage reporter "src". ...
 * ```
 *
 * @since 2.0.0
 */

export function toCoverageReporters(values: Array<ReporterEntryType>): Array<ReporterEntryType> {
    const split = values.flatMap((value): Array<ReporterEntryType> => typeof value === 'string' ? value.split(',').map(name => name.trim()) : [ value ]);
    const reporters = [ ...new Set(split.filter(Boolean)) ];
    const unknown = reporters.map(entry => typeof entry === 'string' ? entry : entry[0]).find(name => !(<ReadonlyArray<string>> COVERAGE_REPORTERS).includes(name));
    if (unknown) throw new Error(
        `Unknown coverage reporter "${ unknown }". Use one of: ${ COVERAGE_REPORTERS.join(', ') }.\n` +
        'Spec paths go before --coverageReporters, or after --.'
    );

    return reporters;
}

/**
 * Compiles paths and globs into one regular expression that tests a path relative to the working directory.
 *
 * @param values - The paths and globs, where a leading `!` leaves the paths it matches out
 * @param cwd - The working directory that the paths are relative to
 * @returns The regular expression, which a path must match to be selected
 *
 * @remarks
 * A glob goes to `globToRegExp` of `@remotex-labs/xglob`,
 * and a plain path selects the file itself and everything below the folder.
 * An absolute value becomes relative to `cwd`, so the path that an IDE passes in selects the same file.
 * Windows separators become `/`, a leading `./` and a trailing `/` are dropped, and `.` alone selects every path.
 * With only `!` values, every path except the ones they match is selected.
 *
 * @example
 * ```ts
 * const pattern = toPattern([ 'src/parser', 'test/**', '!src/legacy' ]);
 *
 * pattern.test('src/parser/lexer.ts'); // true - inside the folder
 * pattern.test('test/a.spec.ts');      // true - matches the glob
 * pattern.test('src/legacy/a.ts');     // false - left out
 * ```
 *
 * @since 2.0.0
 */

export function toPattern(values: Array<string>, cwd: string = process.cwd()): RegExp {
    const include: Array<string> = [];
    const exclude: Array<string> = [];
    for (const value of values) {
        const negated = value.startsWith('!') && !value.startsWith('!(');
        const typed = negated ? value.slice(1) : value;
        const path = toPosix(isAbsolute(typed) ? relative(cwd, typed) : typed).replace(/^(?:\.\/)+|\/+$/g, '');
        let source = `${ path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }(?:/.*)?`;
        if (path === '' || path === '.') source = '.*';
        else if (isGlob(path)) source = globToRegExp(path).source.slice(1, -1);

        (negated ? exclude : include).push(`(?:${ source })`);
    }

    const excluded = exclude.length ? `(?!(?:${ exclude.join('|') })$)` : '';

    return new RegExp(`^${ excluded }(?:${ include.join('|') || '.*' })$`);
}
