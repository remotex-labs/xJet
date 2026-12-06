/**
 * Imports
 */

import { ArgvModule } from '@argv/argv.module';
import { ArgsConfigPath } from '@argv/constants/argv.constant';

/**
 * Tests
 */

const argv = new ArgvModule();

// Parses the flags as the command line would pass them
const parse = (...args: Array<string>): ReturnType<ArgvModule['enhancedParse']> => argv.enhancedParse([ 'node', 'xjet', ...args ]);

describe('ArgvModule', () => {
    describe('parseConfigFile', () => {
        test('should fall back to the default config path', () => {
            expect(argv.parseConfigFile([ 'node', 'xjet' ]).config).toBe(ArgsConfigPath);
        });

        test('should read the path given with --config or -c', () => {
            expect(argv.parseConfigFile([ 'node', 'xjet', '--config', 'a.ts' ]).config).toBe('a.ts');
            expect(argv.parseConfigFile([ 'node', 'xjet', '-c', 'b.ts' ]).config).toBe('b.ts');
        });

        test('should ignore the flags that only the full parse knows', () => {
            expect(() => argv.parseConfigFile([ 'node', 'xjet', '--nope', '--env', 'x' ])).not.toThrow();
        });
    });

    describe('enhancedParse', () => {
        test('should leave out every flag that was not typed, except the config path', () => {
            const args = parse();

            expect(args.config).toBe(ArgsConfigPath);
            expect([ args.bail, args.watch, args.coverage, args.timeout ]).toEqual([ undefined, undefined, undefined, undefined ]);
        });

        test('should read positional paths', () => {
            expect(parse('src/parser', 'src/a.spec.ts').paths).toEqual([ 'src/parser', 'src/a.spec.ts' ]);
        });

        test('should throw on an unknown flag', () => {
            expect(() => parse('--nope')).toThrow('Unknown argument: nope');
        });

        test('should parse numbers, and reject a value that is not one', () => {
            const args = parse('-t', '200', '-p', '3', '--seed', '42');

            expect([ args.timeout, args.parallel, args.seed ]).toEqual([ 200, 3, 42 ]);
            expect(() => parse('-t', 'soon')).toThrow('--timeout expects a number, received "soon".');
        });

        test('should accept a log level in any case, and reject one that is not a choice', () => {
            expect(parse('-l', 'Debug').logLevel).toBe('debug');
            expect(() => parse('-l', 'loud')).toThrow('Invalid values');
        });

        test('should keep a flag that was passed as false', () => {
            expect(parse('--no-bail').bail).toBe(false);
        });
    });

    describe('the coverage flags', () => {
        test('should turn coverage on with --coverage or Jest\'s --collectCoverage', () => {
            expect(parse('--coverage').coverage).toBe(true);
            expect(parse('--collectCoverage').coverage).toBe(true);
        });

        test('should turn coverage on when the reporters are named, apart or joined by commas', () => {
            expect(parse('--cr', 'html', 'text')).toMatchObject({ coverage: true, coverageReporters: [ 'html', 'text' ] });
            expect(parse('--coverageReporters', 'html,lcov')).toMatchObject({ coverage: true, coverageReporters: [ 'html', 'lcov' ] });
        });

        test('should let --no-coverage win over the named reporters', () => {
            expect(parse('--cr', 'html', '--no-coverage').coverage).toBe(false);
        });

        test('should give the spec paths typed after the reporters back to the run', () => {
            expect(parse('src/a', '--cr', 'html', 'src/b')).toMatchObject({ paths: [ 'src/a', 'src/b' ], coverageReporters: [ 'html' ] });
        });

        test('should reject a reporter that xJet-coverage does not write, and an empty list', () => {
            expect(() => parse('--cr', 'xml')).toThrow('Unknown coverage reporter "xml"');
            expect(() => parse('--cr')).toThrow('Not enough arguments following: cr');
        });

        test('should read the short aliases of the folder and of all', () => {
            expect(parse('--cd', 'reports/coverage', '--ca')).toMatchObject({ coverageDirectory: 'reports/coverage', coverageAll: true });
        });

        test('should parse the thresholds as JSON, and reject a value that is not JSON', () => {
            expect(parse('--coverageThreshold', '{"global":{"lines":80}}').coverageThreshold).toEqual({ global: { lines: 80 } });
            expect(() => parse('--coverageThreshold', 'nope')).toThrow('--coverageThreshold expects JSON, received "nope".');
        });

        test('should read the Jest names of the coverage files', () => {
            const args = parse('--collectCoverageFrom', 'src/**', '!src/gen/**', '--coveragePathIgnorePatterns', 'fixtures');

            expect(args.collectCoverageFrom).toEqual([ 'src/**', '!src/gen/**' ]);
            expect(args.coveragePathIgnorePatterns).toEqual([ 'fixtures' ]);
        });
    });

    describe('the options that the project declares', () => {
        test('should parse them with their defaults and choices', () => {
            const declared = { env: { type: <const> 'string', choices: [ 'local', 'staging' ], default: 'local' } };

            expect(argv.enhancedParse([ 'node', 'xjet' ], declared).env).toBe('local');
            expect(argv.enhancedParse([ 'node', 'xjet', '--env', 'staging' ], declared).env).toBe('staging');
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--env', 'prod' ], declared)).toThrow('Invalid values');
        });

        test('should leave out one that takes the name of an xJet flag, so the flag keeps its meaning', () => {
            expect(argv.enhancedParse([ 'node', 'xjet', '--bail' ], { bail: { type: 'string' } }).bail).toBe(true);
        });
    });
});
