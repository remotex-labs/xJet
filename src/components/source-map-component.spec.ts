/**
 * Imports
 */

import { join } from 'path';
import { pathToFileURL } from 'url';
import { inlineSourceMap } from '@components/source-map.component';

/**
 * Tests
 */

// Decodes the source map of an inline comment
const decode = (comment: string): any => JSON.parse(Buffer.from(comment.match(/base64,(\S+)/)![1], 'base64').toString());

describe('inlineSourceMap', () => {
    test('should give nothing for a spec without a map', () => {
        expect(inlineSourceMap('')).toBe('');
    });

    test('should turn the sources into file URLs of the project and shift the mappings past the lines in front', () => {
        const map = JSON.stringify({ version: 3, sources: [ '../src/a.spec.ts' ], mappings: 'AAAA', sourceRoot: 'x' });
        const comment = inlineSourceMap(map, 2, '/app/a.spec.ts');

        expect(decode(comment)).toEqual({ version: 3, sources: [ pathToFileURL(join(process.cwd(), 'src/a.spec.ts')).href ], mappings: ';;AAAA' });
        expect(comment.endsWith('\n//# sourceURL=/app/a.spec.ts\n')).toBe(true);
    });

    test('should leave the name out without a url', () => {
        expect(inlineSourceMap(JSON.stringify({ version: 3, sources: [], mappings: '' }))).not.toContain('sourceURL');
    });
});
