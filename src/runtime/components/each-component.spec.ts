/**
 * Imports
 */

import { each, parseTemplate } from '@runtime/components/each.component';

/**
 * Tests
 */

const block = (): void => undefined;

describe('parseTemplate', () => {
    const template = (strings: TemplateStringsArray, ...values: Array<unknown>) => parseTemplate(strings, values);

    test('should build one object per row from the headings', () => {
        const rows = template`
            a  | b
            ${ 1 } | ${ 'x' }
            ${ 2 } | ${ 'y' }
        `;

        expect(rows).toEqual([{ a: 1, b: 'x' }, { a: 2, b: 'y' }]);
    });

    test('should throw when a heading is empty', () => {
        expect(() => template`a | | b ${ 1 }`).toThrow('Template string headings must not be empty');
    });

    test('should throw when the values do not fill the last row', () => {
        expect(() => template`a | b ${ 1 } ${ 2 } ${ 3 }`).toThrow('Not enough arguments supplied for given headings.');
    });
});

describe('each', () => {
    let executor: ReturnType<typeof xJet.fn>;

    beforeEach(() => {
        executor = xJet.fn();
    });

    test('should spread an array row of a table into the block arguments', () => {
        each(<any> executor, [[ 1, 2, 3 ], [ 4, 5, 9 ]])('adds %d + %d', block);

        expect(executor.mock.calls).toEqual([
            [ 'adds 1 + 2', block, [ 1, 2, 3 ], undefined ],
            [ 'adds 4 + 5', block, [ 4, 5, 9 ], undefined ]
        ]);
    });

    test('should pass any other row of a table as the only argument', () => {
        each(<any> executor, [ 'a', { b: 1 }])('case %#', block);

        expect(executor.mock.calls).toEqual([
            [ 'case 0', block, [ 'a' ], undefined ],
            [ 'case 1', block, [{ b: 1 }], undefined ]
        ]);
    });

    test('should pass each variadic case whole, arrays included', () => {
        each(<any> executor, [ 1, 2 ], { name: 'x' })('case %#', block);

        expect(executor.mock.calls.map(call => call[2])).toEqual([[[ 1, 2 ]], [{ name: 'x' }]]);
    });

    test('should accept a single non-array case', () => {
        each(<any> executor, { name: 'only' })('reads $name', block);

        expect(executor.mock.calls).toEqual([[ 'reads only', block, [{ name: 'only' }], undefined ]]);
    });

    test('should build object rows from a tagged template', () => {
        const strings = Object.assign([ 'a | b\n', ' | ', '\n', ' | ', '' ], { raw: [] });
        each(<any> executor, strings, 1, 'x', 2, 'y')('$a is $b', block);

        expect(executor.mock.calls).toEqual([
            [ '1 is x', block, [{ a: 1, b: 'x' }], undefined ],
            [ '2 is y', block, [{ a: 2, b: 'y' }], undefined ]
        ]);
    });

    test('should hand the timeout to every case', () => {
        each(<any> executor, [ 1, 2 ])('case %s', block, 50);

        expect(executor.mock.calls.map(call => call[3])).toEqual([ 50, 50 ]);
    });

    test('should format the name with %s, %d, %#, and $var', () => {
        each(<any> executor, [[ 'a', 1.5 ]])('%# %s %d', block);
        each(<any> executor, { user: { name: 'Ann' } }, { user: { name: 'Bo' } })('$# greets $user.name', block);

        expect(executor.mock.calls.map(call => call[0])).toEqual([ '0 a 1.5', '0 greets Ann', '1 greets Bo' ]);
    });

    test.each(
        { case: 'an empty table', args: [[]] },
        { case: 'no arguments', args: [] }
    )('should throw for $case', ({ args }: any) => {
        expect(() => each(<any> executor, ...args)).toThrow('`.each` needs at least one case.');
    });

    test('should register nothing until the returned function is called', () => {
        each(<any> executor, [ 1 ]);

        expect(executor).not.toHaveBeenCalled();
    });
});
