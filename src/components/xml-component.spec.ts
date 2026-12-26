/**
 * Imports
 */

import { escapeXml, xmlAttributes } from '@components/xml.component';

/**
 * Tests
 */

describe('escapeXml', () => {
    test.each`
        text         | expected
        ${ '&' }     | ${ '&amp;' }
        ${ '"' }     | ${ '&quot;' }
        ${ '\'' }    | ${ '&apos;' }
        ${ '<' }     | ${ '&lt;' }
        ${ '>' }     | ${ '&gt;' }
    `('should escape $text as $expected', ({ text, expected }: any) => {
        expect(escapeXml(text)).toBe(expected);
    });

    test('should drop the control characters XML cannot hold and keep tabs and newlines', () => {
        expect(escapeXml('a\x00b\x1Bc\td\ne\rf')).toBe('abc\td\ne\rf');
    });

    test('should leave plain text untouched', () => {
        expect(escapeXml('plain text 123')).toBe('plain text 123');
    });
});

describe('xmlAttributes', () => {
    test('should write each value as an escaped attribute with a leading space', () => {
        expect(xmlAttributes({ name: 'a<b', count: 3 })).toBe(' name="a&lt;b" count="3"');
    });

    test('should leave out undefined values', () => {
        expect(xmlAttributes({ name: 'a', skipped: undefined })).toBe(' name="a"');
    });

    test('should return an empty string for no values', () => {
        expect(xmlAttributes({})).toBe('');
    });
});
