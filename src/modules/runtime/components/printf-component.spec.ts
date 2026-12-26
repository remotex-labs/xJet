/**
 * Imports
 */

import { format, printf } from '@runtime/components/printf.component';

/**
 * Tests
 */

describe('printf', () => {
    test.each`
        name                      | args                            | index | expected
        ${ 'adds $a and $b' }     | ${ [{ a: 1, b: 2 }] }           | ${ 0 } | ${ 'adds 1 and 2' }
        ${ 'reads $user.name' }   | ${ [{ user: { name: 'ada' } }] } | ${ 0 } | ${ 'reads ada' }
        ${ 'keeps $missing' }     | ${ [{}] }                       | ${ 0 } | ${ 'keeps $missing' }
        ${ 'case $#' }            | ${ [{}] }                       | ${ 4 } | ${ 'case 4' }
        ${ '%s is %d' }           | ${ [ 'a', '7' ] }               | ${ 0 } | ${ 'a is 7' }
        ${ '%i and %j' }          | ${ [ 2.9, [ 1 ]] }             | ${ 0 } | ${ '2 and [1]' }
        ${ '%# at 100%%' }        | ${ [] }                         | ${ 2 } | ${ '2 at 100%' }
    `('should name $name as $expected', ({ name, args, index, expected }: any) => {
        expect(printf(name, args, index)).toBe(expected);
    });
});

describe('format', () => {
    test.each`
        args                         | expected
        ${ [] }                      | ${ '' }
        ${ [ 'plain' ] }             | ${ 'plain' }
        ${ [ 'a %s b', 'x' ] }       | ${ 'a x b' }
        ${ [ '%d%%', '5' ] }         | ${ '5%' }
        ${ [ 'left %s' ] }           | ${ 'left %s' }
        ${ [ 'a', 'b', 3 ] }         | ${ 'a b 3' }
    `('should format $args as $expected', ({ args, expected }: any) => {
        expect(format(...args)).toBe(expected);
    });
});
