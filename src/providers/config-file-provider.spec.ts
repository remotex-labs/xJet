/**
 * Imports
 */

import { tmpdir } from 'os';
import { join } from 'path';
import { mkdtempSync, writeFileSync } from 'fs';
import { configFileProvider } from '@providers/config-file.provider';

/**
 * Tests
 */

// Writes a config file into a fresh folder and loads it with the given flags
const load = (source: string, ...args: Array<string>): ReturnType<typeof configFileProvider> => {
    const path = join(mkdtempSync(join(tmpdir(), 'xjet-config-')), 'config.xjet.ts');
    writeFileSync(path, source);

    return configFileProvider(path, [ 'node', 'xjet', ...args ]);
};

describe('configFileProvider', () => {
    test('should run on the defaults when the file is missing', () => {
        const { config } = configFileProvider(join(tmpdir(), 'missing.xjet.ts'), [ 'node', 'xjet' ]);

        expect(config).toMatchObject({ timeout: 5000, reporter: 'default', coverage: false });
        expect(config.files).toEqual([ '**/*.test.ts', '**/*.spec.ts' ]);
    });

    test('should take the file over the defaults, and a typed flag over the file', () => {
        const { config } = load('export default { timeout: 100, bail: true, build: { minify: true } };', '-t', '200');

        expect(config).toMatchObject({ timeout: 200, bail: true, build: { platform: 'node', minify: true } });
    });

    test('should check the values of the file as the flags do', () => {
        expect(load('export default { files: [ "test/**" ], logLevel: "Debug" };').config.files).toEqual([ 'test/**' ]);
        expect(() => load('export default { parallel: "0" };')).toThrow('--parallel expects a whole number of at least 1');
    });

    test('should parse the flags that userArgv declares, and hand every flag to the file on $argv', () => {
        const { config, args } = load(
            'export default { userArgv: { ci: { type: "boolean" } }, reporter: $argv.ci ? "junit" : "default", verbose: $argv.bail };',
            '--ci', '-b'
        );

        expect(args.ci).toBe(true);
        expect(config).toMatchObject({ reporter: 'junit', verbose: true });
        expect('userArgv' in config).toBe(false);
    });

    test('should keep the reporters given with options, and the runners as the file built them', () => {
        const { config } = load(`
            class Runner { name = 'sandbox'; connect() {} dispatch() {} }
            export default { coverageReporters: [ 'html', [ 'text', { skipFull: true } ] ], testRunners: [ new Runner() ] };
        `);

        expect(config.coverageReporters).toEqual([ 'html', [ 'text', { skipFull: true }]]);
        expect(config.testRunners![0]).toMatchObject({ name: 'sandbox', connect: expect.any(Function) });
    });

    test('should keep only the runner that --runner names, and reject a name that no runner has', () => {
        const file = 'class Runner { constructor(name) { this.name = name; } connect() {} dispatch() {} }\n'
            + 'export default { testRunners: [ new Runner("a"), new Runner("b") ] };';

        expect(load(file, '--runner', 'b').config.testRunners!.map(runner => runner.name)).toEqual([ 'b' ]);
        expect(() => load(file, '--runner', 'c')).toThrow('No test runner is named "c".');
    });

    test('should debug one suite at a time, on a single test runner', () => {
        const file = 'class Runner { constructor(name) { this.name = name; } connect() {} dispatch() {} }\n'
            + 'export default { testRunners: [ new Runner("a"), new Runner("b") ] };';

        expect(load('export default {};', '--debug').config).toMatchObject({ debug: true, parallel: 1 });
        expect(() => load(file, '--debug')).toThrow('--debug runs on one test runner. Pick it with --runner <name>.');
        expect(load(file, '--debug', '--runner', 'a').config.testRunners).toHaveLength(1);
    });

    test('should read a key of the file that is the alias of a flag, such as Jest\'s collectCoverageFrom, as the flag', () => {
        const { config } = load('export default { collectCoverageFrom: [ "lib/**" ] };');

        expect([ config.coverageInclude, 'collectCoverageFrom' in config ]).toEqual([[ 'lib/**' ], false ]);
    });

    test('should reject a flag that neither xJet nor the file declares', () => {
        // A failed parse prints the banner to stderr, which this test expects and need not show
        const write = xJet.spyOn(process.stderr, 'write').mockReturnValue(true);

        try {
            expect(() => load('export default {};', '--ci')).toThrow('Unknown argument: ci');
        } finally {
            write.mockRestore();
        }
    });
});
