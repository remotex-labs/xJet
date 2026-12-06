/**
 * Imports
 */

import { COVERAGE_REPORTERS } from '@constants/coverage.constant';
import { splitCoverageReporters, toJson, toNumber } from '@argv/components/coerce.component';

/**
 * Tests
 */

describe('toNumber', () => {
    test('should read a number', () => {
        expect(toNumber('timeout')('200')).toBe(200);
        expect(toNumber('timeout')('0.5')).toBe(0.5);
    });

    test('should reject a value that is not a number, naming the flag and the value', () => {
        expect(() => toNumber('timeout')('soon')).toThrow('--timeout expects a number, received "soon".');
        expect(() => toNumber('seed')('')).toThrow('--seed expects a number, received "".');
        expect(() => toNumber('parallel')('Infinity')).toThrow('--parallel expects a number');
    });
});

describe('toJson', () => {
    test('should parse JSON', () => {
        expect(toJson('coverageThreshold')('{"global":{"lines":80}}')).toEqual({ global: { lines: 80 } });
    });

    test('should reject a value that is not JSON, naming the flag and the value', () => {
        expect(() => toJson('coverageThreshold')('nope')).toThrow('--coverageThreshold expects JSON, received "nope".');
    });
});

describe('splitCoverageReporters', () => {
    test('should read reporters given apart or joined by commas, in order and each once', () => {
        expect(splitCoverageReporters([ 'html,text', 'lcov', 'text' ])).toEqual({ reporters: [ 'html', 'text', 'lcov' ], paths: [] });
    });

    test('should accept every reporter that xJet-coverage writes', () => {
        expect(splitCoverageReporters([ COVERAGE_REPORTERS.join(',') ]).reporters).toEqual([ ...COVERAGE_REPORTERS ]);
    });

    test('should give back the values that are paths, since no reporter name holds a slash, a dot, or a star', () => {
        expect(splitCoverageReporters([ 'html', 'src/parser', 'a.spec.ts', '**/*.spec.ts' ])).toEqual({
            reporters: [ 'html' ],
            paths: [ 'src/parser', 'a.spec.ts', '**/*.spec.ts' ]
        });
    });

    test('should ignore empty names from stray commas', () => {
        expect(splitCoverageReporters([ 'html,,text,' ]).reporters).toEqual([ 'html', 'text' ]);
    });

    test('should reject a name that is not a reporter, with the names it accepts', () => {
        expect(() => splitCoverageReporters([ 'xml' ])).toThrow(`Unknown coverage reporter "xml". Use one of: ${ COVERAGE_REPORTERS.join(', ') }.`);
    });
});
