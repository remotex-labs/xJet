/**
 * Imports
 */

import { each } from '@runtime/components/each.component';

/**
 * Tests
 */

// Runs an .each declaration and gives back the name and arguments of every case it declared
const cases = (...input: Array<unknown>): Array<[ string, Array<unknown> ]> => {
    const declared: Array<[ string, Array<unknown> ]> = [];
    each((name, _, args) => declared.push([ name, args ]), ...input)('case %# $a', () => undefined);

    return declared;
};

describe('each', () => {
    test('should give each case as the one argument, an array case whole, with one argument for each case', () => {
        expect(cases([ 1, 2 ], [ 3, 4 ])).toEqual([[ 'case 0 $a', [[ 1, 2 ]]], [ 'case 1 $a', [[ 3, 4 ]]]]);
    });

    test('should spread the array rows of one array of rows into the arguments', () => {
        expect(cases([[ 1, 2 ], [ 3, 4 ]])).toEqual([[ 'case 0 $a', [ 1, 2 ]], [ 'case 1 $a', [ 3, 4 ]]]);
    });

    test('should read one array of rows, and give a row that is not an array as one argument', () => {
        expect(cases([{ a: 1 }, 'x' ])).toEqual([[ 'case 0 1', [{ a: 1 }]], [ 'case 1 $a', [ 'x' ]]]);
    });

    test('should read a tagged template table into one object for each row', () => {
        const strings = Object.assign([ 'a | b\n', ' | ', '\n', ' | ', '' ], { raw: [] });

        expect(cases(strings, 1, 2, 3, 4)).toEqual([[ 'case 0 1', [{ a: 1, b: 2 }]], [ 'case 1 3', [{ a: 3, b: 4 }]]]);
    });

    test.each(
        { case: 'no cases', input: [[]], message: '.each needs at least one case.' },
        { case: 'a table it cannot fill', input: [ Object.assign([ 'a | b' ], { raw: [] }), 1 ], message: 'do not fill its 2 columns' }
    )('should throw for $case', ({ input, message }) => {
        expect(() => cases(...input)).toThrow(message);
    });
});
