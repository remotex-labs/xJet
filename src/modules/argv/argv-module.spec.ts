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
    // A failed parse prints the banner to stderr before it throws, which these tests expect and need not show
    beforeEach(() => {
        xJet.spyOn(process.stderr, 'write').mockReturnValue(true);
    });

    afterEach(() => {
        xJet.restoreAllMocks();
    });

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

        test('should reject --config without a path', () => {
            expect(() => argv.parseConfigFile([ 'node', 'xjet', '--config' ])).toThrow('Not enough arguments following: config');
        });
    });

    describe('enhancedParse', () => {
        test('should leave out every flag that was not typed, except the config path', () => {
            const args = parse();

            expect(args.config).toBe(ArgsConfigPath);
            expect([ args.bail, args.watch, args.coverage, args.timeout ]).toEqual([ undefined, undefined, undefined, undefined ]);
        });

        test('should compile the positional paths and the ones after -- into one pattern', () => {
            const { paths, _ } = parse('src/parser', 'src/**/a.spec.ts', '--', 'test');

            expect([ 'src/parser/b.ts', 'src/x/a.spec.ts', 'test/c.ts' ].every(path => paths!.test(path))).toBe(true);
            expect(paths!.test('lib/d.ts')).toBe(false);
            expect(_).toEqual([]);
        });

        test('should leave out the paths when none were typed', () => {
            expect('paths' in parse()).toBe(false);
        });

        test('should give back only the full names of the flags', () => {
            const args = parse('-b', '--cr', 'html', '--co');

            expect([ args.bail, args.coverage ]).toEqual([ true, true ]);
            expect([ 'b', 'cr', 'co', 'coverage-reporters' ].filter(key => key in args)).toEqual([]);
        });

        test('should keep the globs of --files, and compile the regular expressions of --filter', () => {
            const args = parse('--files', '**/*.test.ts', '-f', '^parser', 'reads');

            expect(args.files).toEqual([ '**/*.test.ts' ]);
            expect([ args.filter!.test('parser > skips'), args.filter!.test('lexer > reads') ]).toEqual([ true, true ]);
        });

        test('should read --exact as name paths', () => {
            expect(parse('-e', 'parser > reads %d').exact).toEqual([[ 'parser', 'reads %d' ]]);
        });

        test('should keep the last value of a flag that was typed twice', () => {
            expect(parse('-t', '200', '-t', '300', '-r', 'json', '-r', 'junit')).toMatchObject({ timeout: 300, reporter: 'junit' });
        });

        test.each`
            flag
            ${ '-r' }
            ${ '--files' }
        `('should reject $flag without a value', ({ flag }: any) => {
            expect(() => parse(flag)).toThrow('Not enough arguments following');
        });

        test('should throw on an unknown flag', () => {
            expect(() => parse('--nope')).toThrow('Unknown argument: nope');
        });

        test('should parse numbers, and reject a value that is not one', () => {
            const args = parse('-t', '200', '-p', '3', '--seed', '42');

            expect([ args.timeout, args.parallel, args.seed ]).toEqual([ 200, 3, 42 ]);
            expect(() => parse('-t', 'soon')).toThrow('--timeout expects a whole number of at least 0, received "soon".');
            expect(() => parse('-p', '0')).toThrow('--parallel expects a whole number of at least 1, received "0".');
        });

        test('should turn the shuffle on with a seed, unless --no-randomize turns it off', () => {
            expect(parse('--seed', '42').randomize).toBe(true);
            expect(parse('--seed', '42', '--no-randomize').randomize).toBe(false);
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
        test('should turn coverage on with --coverage or its alias --co', () => {
            expect(parse('--coverage').coverage).toBe(true);
            expect(parse('--co').coverage).toBe(true);
        });

        test('should turn coverage on when the reporters are named, apart or joined by commas', () => {
            expect(parse('--cr', 'html', 'text')).toMatchObject({ coverage: true, coverageReporters: [ 'html', 'text' ] });
            expect(parse('--coverageReporters', 'html,lcov')).toMatchObject({ coverage: true, coverageReporters: [ 'html', 'lcov' ] });
        });

        test.each`
            flags
            ${ [ '--coverageAll' ] }
            ${ [ '--coverageDirectory', 'out' ] }
            ${ [ '--coverageInclude', 'src/**' ] }
            ${ [ '--coverageExclude', 'dist/**' ] }
            ${ [ '--coverageThreshold', '{"global":{"lines":80}}' ] }
        `('should turn coverage on for $flags', ({ flags }: any) => {
            expect(parse(...flags).coverage).toBe(true);
        });

        test('should read -u as updateSnapshot', () => {
            expect(parse('-u').updateSnapshot).toBe(true);
        });

        test('should read --debug as a boolean and --runner as the name of a runner', () => {
            expect([ parse('--debug').debug, parse('--runner', 'sandbox').runner ]).toEqual([ true, 'sandbox' ]);
        });

        test('should read --noStackTrace as a boolean', () => {
            expect(parse('--noStackTrace').noStackTrace).toBe(true);
        });

        test('should read --changed as a boolean and --changedSince as the ref that it names', () => {
            expect([ parse('--changed').changed, parse('--changedSince', 'main').changedSince ]).toEqual([ true, 'main' ]);
        });

        test('should leave coverage off without any coverage flag', () => {
            expect(parse('-b').coverage).toBeUndefined();
        });

        test('should let --no-coverage win over the named reporters', () => {
            expect(parse('--cr', 'html', '--no-coverage').coverage).toBe(false);
        });

        test('should take the spec paths before the reporters or after --', () => {
            const args = parse('src/a', '--cr', 'html', '--', 'src/b');

            expect(args.coverageReporters).toEqual([ 'html' ]);
            expect([ args.paths!.test('src/a/x.ts'), args.paths!.test('src/b/x.ts') ]).toEqual([ true, true ]);
        });

        test('should reject a reporter that xJet-coverage does not write, and an empty list', () => {
            expect(() => parse('--cr', 'xml')).toThrow('Unknown coverage reporter "xml"');
            expect(() => parse('--cr', 'html', 'tests')).toThrow('Unknown coverage reporter "tests"');
            expect(() => parse('--cr')).toThrow('Not enough arguments following: cr');
        });

        test('should read the short aliases of the folder and of all', () => {
            expect(parse('--cd', 'reports/coverage', '--ca')).toMatchObject({ coverageDirectory: 'reports/coverage', coverageAll: true });
        });

        test('should parse the thresholds as a JSON object, and reject anything else', () => {
            expect(parse('--coverageThreshold', '{"global":{"lines":80}}').coverageThreshold).toEqual({ global: { lines: 80 } });
            expect(() => parse('--coverageThreshold', '5')).toThrow('--coverageThreshold expects a JSON object, received "5".');
        });

        test('should keep the include and exclude globs, several after one flag or repeated, with Jest\'s name as an alias', () => {
            const args = parse('--collectCoverageFrom', 'src/**', 'lib/**', '--coverageExclude', 'dist/**', '--coverageExclude', 'src/gen/**');

            expect([ args.coverageInclude, args.coverageExclude ]).toEqual([[ 'src/**', 'lib/**' ], [ 'dist/**', 'src/gen/**' ]]);
            expect('collectCoverageFrom' in args).toBe(false);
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

        test('should leave out one that takes an alias of an xJet flag', () => {
            expect(argv.enhancedParse([ 'node', 'xjet', '--cr', 'html' ], { cr: { type: 'boolean' } }).coverageReporters).toEqual([ 'html' ]);
            expect(() => argv.enhancedParse([ 'node', 'xjet', '--env', 'x' ], { env: { type: 'string', alias: 'c' } })).toThrow('Unknown argument');
        });
    });
});
