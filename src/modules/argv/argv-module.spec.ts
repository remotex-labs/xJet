/**
 * Imports
 */

import { ArgvModule } from '@argv/argv.module';
import { ArgsConfigPath, ArgsDefaultOptions } from '@argv/constants/argv.constant';

/**
 * Tests
 */

const argv = new ArgvModule();
const parse = (...args: Array<string>): ReturnType<ArgvModule['toConfig']> =>
    argv.toConfig(argv.enhancedParse([ 'node', 'xjet', ...args ]));

describe('ArgvModule', () => {
    describe('parseConfigFile', () => {
        test('should fall back to the default config path', () => {
            expect(argv.parseConfigFile([ 'node', 'xjet' ]).config).toBe(ArgsConfigPath);
        });

        test('should read the path given with --config or -c', () => {
            expect(argv.parseConfigFile([ 'node', 'xjet', '--config', 'a.ts' ]).config).toBe('a.ts');
            expect(argv.parseConfigFile([ 'node', 'xjet', '-c', 'b.ts' ]).config).toBe('b.ts');
        });

        test('should ignore flags that only the full parse knows', () => {
            expect(argv.parseConfigFile([ 'node', 'xjet', '--nope', '-c', 'a.ts' ]).config).toBe('a.ts');
        });
    });

    describe('enhancedParse', () => {
        test('should throw on an unknown flag', () => {
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--nope' ])).toThrow('Unknown argument');
        });

        test('should throw on a log level that is not one of the choices', () => {
            expect(() => argv.enhancedParse([ 'node', 'xjet', '-l', 'loud' ])).toThrow('Invalid values');
        });

        test('should accept a log level in any case', () => {
            expect(argv.enhancedParse([ 'node', 'xjet', '-l', 'Debug' ]).logLevel).toBe('debug');
        });

        test('should parse numbers as numbers', () => {
            const args = argv.enhancedParse([ 'node', 'xjet', '-t', '200', '-p', '3' ]);

            expect(args.timeout).toBe(200);
            expect(args.parallel).toBe(3);
        });
    });

    describe('toConfig', () => {
        test('should leave out every flag that was not typed', () => {
            expect(parse()).toEqual({});
        });

        test('should add positional paths to the suites', () => {
            expect(parse('src/a', '-s', 'src/b')).toEqual({ suites: [ 'src/b', 'src/a' ] });
        });

        test('should collect repeated filters', () => {
            expect(parse('-f', 'a', '-f', 'b').filter).toEqual([ 'a', 'b' ]);
        });

        test('should split an exact name on the separator', () => {
            expect(parse('-e', 'parser > reads %d').exact).toEqual([[ 'parser', 'reads %d' ]]);
        });

        test('should read an exact name given as a JSON array', () => {
            expect(parse('-e', '["a > b","c"]').exact).toEqual([[ 'a > b', 'c' ]]);
        });

        test('should keep brackets that are not JSON as part of the name', () => {
            expect(parse('-e', '[draft] test').exact).toEqual([[ '[draft] test' ]]);
        });

        test('should turn randomize on when a seed is given', () => {
            expect(parse('--seed', '7')).toEqual({ seed: 7, randomize: true });
        });

        test('should keep a flag that was passed as false', () => {
            expect(parse('--no-bail').bail).toBe(false);
        });

        test('should pass the coverage switch through', () => {
            expect(parse('--coverage').coverage).toBe(true);
        });

        test('should read --collectCoverage as --coverage', () => {
            expect(parse('--collectCoverage')).toEqual({ coverage: true });
        });

        test('should pass the coverage options through under Jest\'s names', () => {
            expect(parse(
                '--coverageDirectory', 'out',
                '--coverageReporters', 'text-summary', 'cobertura',
                '--collectCoverageFrom', 'src/**', '!src/gen/**',
                '--coveragePathIgnorePatterns', 'fixtures',
                '--coverageThreshold', '{"global":{"lines":80}}'
            )).toEqual({
                coverageDirectory: 'out',
                coverageReporters: [ 'text-summary', 'cobertura' ],
                collectCoverageFrom: [ 'src/**', '!src/gen/**' ],
                coveragePathIgnorePatterns: [ 'fixtures' ],
                coverageThreshold: { global: { lines: 80 } }
            });
        });

        test('should collect a repeated array flag', () => {
            expect(parse('--coverageReporters', 'json', '--coverageReporters', 'html').coverageReporters).toEqual([ 'json', 'html' ]);
        });
    });

    describe('the coverage flags', () => {
        test.each(
            { reporter: 'text' }, { reporter: 'text-summary' }, { reporter: 'text-lcov' }, { reporter: 'teamcity' },
            { reporter: 'json' }, { reporter: 'json-summary' }, { reporter: 'lcov' }, { reporter: 'lcovonly' },
            { reporter: 'html' }, { reporter: 'clover' }, { reporter: 'cobertura' }, { reporter: 'none' }
        )('should accept the coverage reporter $reporter', ({ reporter }: any) => {
            expect(argv.enhancedParse([ 'node', 'xjet', '--coverageReporters', reporter ]).coverageReporters).toEqual([ reporter ]);
        });

        test('should throw on a coverage reporter that is not one of the choices', () => {
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--coverageReporters', 'pdf' ])).toThrow('Invalid values');
        });

        test('should parse a flat --coverageThreshold as JSON', () => {
            expect(argv.enhancedParse([ 'node', 'xjet', '--coverageThreshold', '{"lines":-2}' ]).coverageThreshold).toEqual({ lines: -2 });
        });

        test('should throw on a --coverageThreshold that is not JSON', () => {
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--coverageThreshold', '{lines:80}' ]))
                .toThrow('--coverageThreshold expects JSON, received "{lines:80}".');
        });

        test('should throw on a --coverageThreshold without a value', () => {
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--coverageThreshold' ])).toThrow('Not enough arguments following: coverageThreshold');
        });
    });
});

describe('ArgsDefaultOptions', () => {
    test('should give only config a default', () => {
        const withDefault = Object.entries(ArgsDefaultOptions).filter(([ , option ]) => option.default !== undefined).map(([ name ]) => name);

        expect(withDefault).toEqual([ 'config' ]);
    });
});
