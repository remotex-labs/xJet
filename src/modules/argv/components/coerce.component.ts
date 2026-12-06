/**
 * Imports
 */

import { COVERAGE_REPORTERS } from '@constants/coverage.constant';

/**
 * Builds a coerce function that turns a flag value into a number, or rejects it.
 *
 * @param name - The flag name, for the message
 * @returns The coerce function for yargs
 *
 * @remarks
 * The flags that take a number are declared as strings and coerced here, so a value that is not a number
 * fails the parse with the value that was typed, instead of reaching the run as `NaN`.
 *
 * @example
 * ```ts
 * toNumber('timeout')('200');  // 200
 * toNumber('timeout')('soon'); // throws: --timeout expects a number, received "soon".
 * ```
 *
 * @since 2.0.0
 */

export function toNumber(name: string): (value: string) => number {
    return (value: string): number => {
        const parsed = Number(value);
        if (value === '' || !Number.isFinite(parsed)) throw new Error(`--${ name } expects a number, received "${ value }".`);

        return parsed;
    };
}

/**
 * Builds a coerce function that parses a flag value as JSON, or rejects it.
 *
 * @param name - The flag name, for the message
 * @returns The coerce function for yargs
 *
 * @remarks
 * A value that is not JSON fails the parse with the value that was typed.
 *
 * @example
 * ```ts
 * toJson('coverageThreshold')('{"global":{"lines":80}}'); // { global: { lines: 80 } }
 * ```
 *
 * @since 2.0.0
 */

export function toJson(name: string): (value: string) => unknown {
    return (value: string): unknown => {
        try {
            return JSON.parse(value);
        } catch {
            throw new Error(`--${ name } expects JSON, received "${ value }".`);
        }
    };
}

/**
 * Splits the values that follow `--coverageReporters` into the reporters and the spec paths typed after them.
 *
 * @param values - The values that follow the flag
 * @returns The reporter names, in order and each one once, and the paths that came after them
 *
 * @throws Error - When a value is neither a reporter nor a path, with the names that xJet-coverage writes
 *
 * @remarks
 * The flag takes a list, so yargs also hands it the paths typed after it, as Jest's does.
 * No reporter name holds a `/`, a `.`, or a `*`, so a value that does is a path and goes back to the run.
 * `--cr html text` and `--cr html,text` read the same, so a list copied from a config file works as it is.
 *
 * @example
 * ```ts
 * splitCoverageReporters([ 'html,text', 'src/parser' ]); // { reporters: [ 'html', 'text' ], paths: [ 'src/parser' ] }
 * splitCoverageReporters([ 'xml' ]);                     // throws: Unknown coverage reporter "xml". Use one of: ...
 * ```
 *
 * @since 2.0.0
 */

export function splitCoverageReporters(values: Array<string>): { reporters: Array<string>; paths: Array<string> } {
    const reporters: Array<string> = [];
    const paths: Array<string> = [];
    for (const value of values) {
        if (/[/\\.*]/.test(value)) {
            paths.push(value);
            continue;
        }

        for (const name of value.split(',')) {
            const reporter = name.trim();
            if (!reporter || reporters.includes(reporter)) continue;
            if (!(<ReadonlyArray<string>> COVERAGE_REPORTERS).includes(reporter)) {
                throw new Error(`Unknown coverage reporter "${ reporter }". Use one of: ${ COVERAGE_REPORTERS.join(', ') }.`);
            }

            reporters.push(reporter);
        }
    }

    return { reporters, paths };
}
