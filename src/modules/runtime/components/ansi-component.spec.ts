/**
 * Imports
 */

import { stripAnsi } from '@runtime/components/ansi.component';

/**
 * Tests
 */

describe('stripAnsi', () => {
    test.each`
        case                  | text                                                  | expected
        ${ 'a color' }        | ${ '\x1b[31mred\x1b[39m' }                            | ${ 'red' }
        ${ 'a 256 color' }    | ${ '\x1b[38;5;203mpink\x1b[0m' }                      | ${ 'pink' }
        ${ 'a cursor move' }  | ${ 'a\x1b[2Kb\x1b[1A' }                               | ${ 'ab' }
        ${ 'a link' }         | ${ '\x1b]8;;https://x.dev\x07site\x1b]8;;\x07' }      | ${ 'site' }
        ${ 'plain text' }     | ${ 'plain' }                                          | ${ 'plain' }
    `('should remove $case', ({ text, expected }: any) => {
        expect(stripAnsi(text)).toBe(expected);
    });
});
