/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { BlockType } from '@runtime/interfaces/suite.interface';

/**
 * Imports
 */

import { printf } from '@runtime/components/printf.component';

/**
 * The callback that declares one case of an `.each` table as a test or a `describe`.
 *
 * @remarks
 * It receives the formatted name, the body, the arguments of the case, and the timeout.
 *
 * @example
 * ```ts
 * const declare: DeclareType = (name, fn, args, timeout) => register(name, () => fn(...args), timeout);
 * ```
 *
 * @since 2.0.0
 */

export type DeclareType = (name: string, fn: BlockType, args: Array<unknown>, timeout?: number) => void;

/**
 * Reads the rows of a tagged template table.
 *
 * @param strings - The strings of the template, whose first one holds the headings
 * @param values - The values of the template, row after row
 * @returns One object for each row, keyed by the headings
 *
 * @throws Error - When a heading is empty or the values do not fill the last row
 *
 * @remarks
 * The headings are the first string of the template, separated by `|`.
 * The other strings only separate the values, so the values fill the rows from left to right.
 *
 * @example
 * ```ts
 * // the strings and values of `a | b\n${ 1 } | ${ 2 }`
 * table(strings, [ 1, 2 ]); // [ { a: 1, b: 2 } ]
 * ```
 *
 * @since 2.0.0
 */

function table(strings: TemplateStringsArray, values: Array<unknown>): Array<Record<string, unknown>> {
    const headings = strings[0].split('|').map(heading => heading.trim());
    if (headings.some(heading => heading === '')) throw new Error('The headings of an .each table must not be empty, and are separated by |.');
    if (values.length % headings.length !== 0) throw new Error(`The values of the .each table do not fill its ${ headings.length } columns.`);

    return Array.from({ length: values.length / headings.length }, (_, row) =>
        Object.fromEntries(headings.map((heading, column) => [ heading, values[row * headings.length + column] ])));
}

/**
 * Turns the cases of an `.each` call into a declaration that declares one test or `describe` for each case.
 *
 * @param declare - Declares one case
 * @param cases - A tagged template table, one array of rows, or one argument for each case
 * @returns The function that takes the name template, the body, and the timeout
 *
 * @throws Error - When there are no cases
 *
 * @remarks
 * In one array of rows, a row that is an array is spread into the arguments of the body,
 * and any other row is its one argument.
 * With one argument for each case, every case is the one argument of the body, an array included,
 * so a case that is itself a list reaches the body whole, as xJet 1.5.3 fixed it.
 * A tagged template table gives each row as one object, keyed by the headings.
 * Each name goes through {@link printf} with the row and its index.
 *
 * @example
 * ```ts
 * each(declare, [[ 1, 2 ], [ 3, 4 ]])('adds %d and %d', (a, b) => {}); // 'adds 1 and 2' and 'adds 3 and 4'
 * each(declare, [ 1, 2 ], [ 3 ])('sums %j', list => {});            // 'sums [1,2]' and 'sums [3]'
 * each(declare, strings, 1, 2)('adds $a and $b', ({ a, b }) => {});  // 'adds 1 and 2'
 * ```
 *
 * @since 2.0.0
 */

export function each(declare: DeclareType, ...cases: Array<unknown>): (name: string, fn: BlockType, timeout?: number) => void {
    const head = cases[0];
    const rows = Array.isArray(head) && 'raw' in head
        ? table(<TemplateStringsArray> head, cases.slice(1)).map(row => [ row ])
        : cases.length === 1 && Array.isArray(head) ? head.map(row => (Array.isArray(row) ? row : [ row ])) : cases.map(row => [ row ]);

    if (rows.length === 0) throw new Error('.each needs at least one case.');

    return (name: string, fn: BlockType, timeout?: number): void => {
        rows.forEach((row, index) => declare(printf(name, row, index), fn, row, timeout));
    };
}
