/**
 * Imports
 */

import { helpText, parseCli } from '@host/cli';

/**
 * Tests
 */

describe('parseCli', () => {
    test('should return no values for an empty command line', () => {
        expect(parseCli([])).toEqual({ config: undefined, help: false, version: false, values: {} });
    });

    test('should add positional arguments to the suites', () => {
        const { values } = parseCli([ '-s', 'src/a', 'src/b', '--suites', 'src/c' ]);

        expect(values.suites).toEqual([ 'src/a', 'src/c', 'src/b' ]);
    });

    test('should keep every value of a repeated flag', () => {
        const { values } = parseCli([ '-f', 'parser', '--filter', 'lexer', '--files', '**/*.a.ts', '--files', '**/*.b.ts' ]);

        expect(values.filter).toEqual([ 'parser', 'lexer' ]);
        expect(values.files).toEqual([ '**/*.a.ts', '**/*.b.ts' ]);
    });

    test('should read the string flags', () => {
        const { config, values } = parseCli([ '-c', 'my.config.ts', '-r', 'json', '--outputFile', 'out.json' ]);

        expect(config).toBe('my.config.ts');
        expect(values).toEqual({ reporter: 'json', outputFile: 'out.json' });
    });

    test('should parse the number flags', () => {
        const { values } = parseCli([ '-t', '250', '--parallel', '3', '--seed', '42' ]);

        expect(values.timeout).toBe(250);
        expect(values.parallel).toBe(3);
        expect(values.seed).toBe(42);
    });

    test.each(
        { flag: '--timeout', value: 'soon' },
        { flag: '--parallel', value: 'many' },
        { flag: '--seed', value: 'Infinity' }
    )('should throw a TypeError when $flag is not a number', ({ flag, value }: any) => {
        expect(() => parseCli([ flag, value ])).toThrow(TypeError);
        expect(() => parseCli([ flag, value ])).toThrow(`${ flag } expects a number, received "${ value }".`);
    });

    test('should turn on randomize when a seed is given', () => {
        expect(parseCli([ '--seed', '7' ]).values.randomize).toBe(true);
    });

    test('should leave randomize out when neither it nor a seed is given', () => {
        expect(parseCli([ '-b' ]).values).not.toHaveProperty('randomize');
    });

    test('should read the boolean flags', () => {
        const { values } = parseCli([ '-b', '-w', '-v', '--coverage', '--randomize', '--clearMocks', '--resetMocks', '--restoreMocks' ]);

        expect(values).toEqual({
            bail: true,
            watch: true,
            verbose: true,
            coverage: true,
            randomize: true,
            clearMocks: true,
            resetMocks: true,
            restoreMocks: true
        });
    });

    test('should lowercase the log level', () => {
        expect(parseCli([ '-l', 'Debug' ]).values.logLevel).toBe('debug');
    });

    test('should read an --exact JSON array as a name path', () => {
        const { values } = parseCli([ '--exact', '["parser", "reads > %d"]' ]);

        expect(values.exact).toEqual([[ 'parser', 'reads > %d' ]]);
    });

    test('should split any other --exact value on the separator', () => {
        const { values } = parseCli([ '-e', 'parser > numbers > reads 1', '-e', '[not json' ]);

        expect(values.exact).toEqual([[ 'parser', 'numbers', 'reads 1' ], [ '[not json' ]]);
    });

    test('should split a JSON value that is not an array', () => {
        expect(parseCli([ '-e', '[1] > b' ]).values.exact).toEqual([[ '[1]', 'b' ]]);
    });

    test('should throw for an unknown flag', () => {
        expect(() => parseCli([ '--nope' ])).toThrow();
    });

    test('should leave out every flag that was not given', () => {
        const { values } = parseCli([ '-t', '10' ]);

        expect(Object.keys(values)).toEqual([ 'timeout' ]);
    });

    test('should report the help and version switches', () => {
        expect(parseCli([ '-h' ]).help).toBe(true);
        expect(parseCli([ '--version' ]).version).toBe(true);
    });
});

describe('helpText', () => {
    test('should list every flag', () => {
        for (const flag of [ '--config', '--files', '--suites', '--filter', '--exact', '--reporter', '--outputFile', '--seed', '--restoreMocks' ]) {
            expect(helpText).toContain(flag);
        }
    });
});
