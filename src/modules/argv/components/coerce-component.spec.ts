/**
 * Imports
 */

import { COVERAGE_REPORTERS } from '@constants/coverage.constant';
import { last, toCoverageReporters, toFilter, toInteger, toJsonObject, toNamePaths, toPattern } from '@argv/components/coerce.component';

/**
 * Tests
 */

describe('last', () => {
    test('should keep a single value, and the last of a repeated flag', () => {
        expect(last('json')).toBe('json');
        expect(last([ 'json', 'junit' ])).toBe('junit');
    });
});

describe('toInteger', () => {
    test('should read a whole number, the last one when the flag was repeated', () => {
        expect(toInteger('200', 'timeout', 0)).toBe(200);
        expect(toInteger([ '200', '300' ], 'timeout', 0)).toBe(300);
    });

    test.each`
        value          | min
        ${ 'soon' }    | ${ 0 }
        ${ '1.5' }     | ${ 0 }
        ${ '0' }       | ${ 1 }
    `('should reject $value with a minimum of $min, naming the flag and the value', ({ value, min }: any) => {
        expect(() => toInteger(value, 'parallel', min))
            .toThrow(`--parallel expects a whole number of at least ${ min }, received "${ value }".`);
    });
});

describe('toJsonObject', () => {
    test('should parse a JSON object', () => {
        expect(toJsonObject('{"global":{"lines":80}}', 'coverageThreshold')).toEqual({ global: { lines: 80 } });
    });

    test.each`
        value
        ${ 'nope' }
        ${ '5' }
        ${ '[]' }
    `('should reject $value, naming the flag and the value', ({ value }: any) => {
        expect(() => toJsonObject(value, 'coverageThreshold'))
            .toThrow(`--coverageThreshold expects a JSON object, received "${ value }".`);
    });
});

describe('toFilter', () => {
    test('should match a name that any of the expressions matches', () => {
        const filter = toFilter([ '^parser', 'reads \\d' ]);

        expect(filter.test('parser > skips')).toBe(true);
        expect(filter.test('lexer > reads 2')).toBe(true);
        expect(filter.test('lexer > skips')).toBe(false);
    });

    test('should reject a value that is not a regular expression, naming it', () => {
        expect(() => toFilter([ 'ok', '(' ])).toThrow('--filter expects a regular expression, received "(".');
    });
});

describe('toNamePaths', () => {
    test('should split a full name on " > "', () => {
        expect(toNamePaths([ 'parser > reads %d' ])).toEqual([[ 'parser', 'reads %d' ]]);
    });

    test('should read a JSON array as the path itself', () => {
        expect(toNamePaths([ '["parser","a > b"]' ])).toEqual([[ 'parser', 'a > b' ]]);
    });

    test('should keep brackets that are not JSON as part of the name', () => {
        expect(toNamePaths([ '[draft] > reads' ])).toEqual([[ '[draft]', 'reads' ]]);
    });
});

describe('toCoverageReporters', () => {
    test('should read reporters given apart or joined by commas, in order and each once', () => {
        expect(toCoverageReporters([ 'html,,text', 'lcov', 'text' ])).toEqual([ 'html', 'text', 'lcov' ]);
    });

    test('should accept every reporter that xJet-coverage writes', () => {
        expect(toCoverageReporters([ COVERAGE_REPORTERS.join(',') ])).toEqual([ ...COVERAGE_REPORTERS ]);
    });

    test('should reject a name that is not a reporter, with the names it accepts and where paths go', () => {
        expect(() => toCoverageReporters([ 'src' ])).toThrow(`Unknown coverage reporter "src". Use one of: ${ COVERAGE_REPORTERS.join(', ') }.`);
        expect(() => toCoverageReporters([ 'src' ])).toThrow('Spec paths go before --coverageReporters, or after --.');
    });
});

describe('toPattern', () => {
    test('should select a file, everything below a folder, and what a glob matches, except what ! leaves out', () => {
        const pattern = toPattern([ 'src/a+b.ts', 'src/parser', 'test/**/*.spec.ts', '!src/parser/legacy' ]);
        const paths = [ 'src/a+b.ts', 'src/parser/x.ts', 'test/deep/c.spec.ts', 'src/aab.ts', 'src/parser-old/x.ts', 'src/parser/legacy/x.ts' ];

        expect(paths.map(path => pattern.test(path))).toEqual([ true, true, true, false, false, false ]);
    });

    test('should select every path except the excluded ones when only ! values are given', () => {
        expect([ toPattern([ '!fixtures' ]).test('src/a.ts'), toPattern([ '!fixtures' ]).test('fixtures/a.ts') ]).toEqual([ true, false ]);
    });

    test.each`
        value                       | path
        ${ './src/' }               | ${ 'src/a.ts' }
        ${ '/project/src/a.ts' }    | ${ 'src/a.ts' }
        ${ '.' }                    | ${ 'any/path.ts' }
        ${ 'src\\parser' }          | ${ 'src/parser/a.ts' }
    `('should read $value as a path relative to the working directory', ({ value, path }: any) => {
        expect(toPattern([ value ], '/project').test(path)).toBe(true);
    });
});
