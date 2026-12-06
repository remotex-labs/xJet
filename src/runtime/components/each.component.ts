/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FunctionType } from '@remotex-labs/xjet-expect';

/**
 * Imports
 */

import { printf } from '@runtime/components/printf.component';

/**
 * The function that `.each` calls once per case to register a test or a describe.
 *
 * @since 1.0.0
 */

export type InvokeType = (description: string, block: FunctionType, args: Array<unknown>, timeout?: number) => void;

/**
 * Converts a template string and input data into an array of structured objects
 *
 * @param templateString - Template string containing column headings separated by pipe characters
 * @param inputData - Array of values to be organized according to the template structure
 * @returns Array of objects where each object represents a row with properties named after the headings
 *
 * @throws Error - When template headings are empty or missing pipe delimiters
 * @throws Error - When the input data length is not a multiple of the headings length
 *
 * @example
 * ```ts
 * const template = parseTemplate(`name|age|role`, ['John', 30, 'Developer', 'Jane', 25, 'Designer']);
 * // Returns: [
 * //   { name: 'John', age: 30, role: 'Developer' },
 * //   { name: 'Jane', age: 25, role: 'Designer' }
 * // ]
 * ```
 *
 * @see each - Function that uses parseTemplate for test case generation
 *
 * @since 1.0.0
 */

export function parseTemplate(templateString: TemplateStringsArray, inputData: Array<unknown>): Array<Record<string, unknown>> {
    // Extract the column headings and remove any leading/trailing whitespace
    const headings: string[] = templateString[0].split('|').map((h: string) => h.trim());
    if (headings.length === 0 || headings.some((h) => h === ''))
        throw new Error('Template string headings must not be empty and should contain pipe delimiters.');

    if ((inputData.length % headings.length) !== 0)
        throw new Error('Not enough arguments supplied for given headings.');

    return Array.from({ length: inputData.length / headings.length }, (_, rowIndex) => {
        return headings.reduce((acc, heading, columnIndex) => {
            acc[heading] = inputData[rowIndex * headings.length + columnIndex];

            return acc;
        }, {} as Record<string, unknown>);
    });
}

/**
 * Builds the `.each` form of `test` or `describe` from its cases.
 *
 * @param executor - The function that registers one test or describe
 * @param args - A table, the cases themselves, or a tagged template with its values
 * @returns A function that takes the name, the block, and an optional timeout
 *
 * @throws Error - When no case is given
 *
 * @remarks
 * Three forms are accepted:
 * - A single array is a table, as in Jest: an array row spreads into the block's arguments,
 *   and any other row is passed as the only argument.
 * - Several arguments are the cases themselves, and each case is passed whole as the only argument.
 * - A tagged template builds one object per row from the header names.
 *
 * The name is formatted per case through `printf`, with `$name` placeholders and the `%` tokens.
 *
 * @example
 * ```ts
 * test.each([ [ 1, 2, 3 ], [ 2, 3, 5 ] ])('adds %i + %i', (a, b, sum) => {
 *     expect(a + b).toBe(sum);
 * });
 * ```
 *
 * @since 1.0.0
 */

export function each(executor: InvokeType, ...args: Array<unknown>): (name: string, block: FunctionType, timeout?: number) => void {
    const head = args[0];
    let rows: Array<Array<unknown>>;

    if (Array.isArray(head) && 'raw' in head) {
        rows = parseTemplate(<TemplateStringsArray> head, args.slice(1)).map(row => [ row ]);
    } else if (args.length === 1 && Array.isArray(head)) {
        rows = head.map(row => Array.isArray(row) ? row : [ row ]);
    } else {
        rows = args.map(row => [ row ]);
    }

    if (rows.length === 0) throw new Error('`.each` needs at least one case.');

    return (name: string, block: FunctionType, timeout?: number): void => {
        rows.forEach((row, index) => executor(printf(name, row, index), block, row, timeout));
    };
}
