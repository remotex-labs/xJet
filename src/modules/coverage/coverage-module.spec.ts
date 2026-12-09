/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strip } from '@remotex-labs/xansi';
import { RunnerService } from '@services/runner.service';
import { CoverageModule } from '@coverage/coverage.module';
import { lcovReport } from '@coverage/reports/lcov.report';
import { forceInject, inject } from '@remotex-labs/xinject';
import { cloverReport } from '@coverage/reports/clover.report';
import { teamcityReport } from '@coverage/reports/teamcity.report';
import { ConfigurationService } from '@services/configuration.service';
import { DefaultConfiguration } from '@constants/configuration.constant';
import { jsonSummaryReport } from '@coverage/reports/json-summary.report';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';

/**
 * Tests
 */

// Inside the working folder, as collected files always are, so the HTML pages land inside the report folder
const file = join(process.cwd(), 'fixtures', 'src', 'a.ts');

describe('CoverageModule', () => {
    let folder: string;
    let out: string;
    let module: CoverageModule;

    const configure = (coverage: object): void => {
        inject(ConfigurationService).set({
            ...DefaultConfiguration,
            coverage: { ...DefaultConfiguration.coverage, enabled: true, reporters: [], directory: out, ...coverage }
        });
    };

    const write = (coverage: object): Array<string> => {
        const print = xJet.fn();
        configure(coverage);
        module.write(print);

        return print.mock.calls.map(([ text ]) => strip(<string> text));
    };

    beforeEach(() => {
        xJet.restoreAllMocks();

        folder = mkdtempSync(join(tmpdir(), 'xjet-coverage-module-'));
        out = join(folder, 'out');
        configure({});
        forceInject(RunnerService);
        module = forceInject(CoverageModule);
        module.collector.reset();
        module.collector.files.set(file, {
            file,
            lines: new Map([[ 1, 1 ], [ 2, 0 ], [ 3, 0 ], [ 4, 2 ], [ 5, 0 ]]),
            functions: new Map([[ '1:1', { name: 'f', line: 1, column: 1, count: 1 }], [ '4:1', { name: 'g', line: 4, column: 1, count: 0 }]]),
            branches: new Map([[ '2:3', { line: 2, column: 3, count: 0 }], [ '4:3', { line: 4, column: 3, count: 3 }]])
        });
    });

    afterEach(() => {
        module.collector.reset();
        inject(ConfigurationService).set(DefaultConfiguration);
        rmSync(folder, { recursive: true, force: true });
    });

    describe('attach', () => {
        test('should hand the coverage events of the runner to the collector', () => {
            const add = xJet.spyOn(module.collector, 'add').mockReturnValue(undefined);
            const files = <any> { '/a.ts': { m: { s: [], f: [], b: [] }, s: [], f: [], b: [] } };
            module.attach();
            inject(RunnerService).next({ kind: 'coverage', source: 'a.spec.ts', files });
            inject(RunnerService).next({ kind: 'suiteStart', source: 'a.spec.ts' });

            expect(add).toHaveBeenCalledTimes(1);
            expect(add).toHaveBeenCalledWith(files);
        });

        test('should listen only once when attached again', () => {
            const add = xJet.spyOn(module.collector, 'add').mockReturnValue(undefined);
            module.attach();
            module.attach();
            inject(RunnerService).next({ kind: 'coverage', source: 'a.spec.ts', files: {} });

            expect(add).toHaveBeenCalledTimes(1);
        });
    });

    describe('write', () => {
        describe('the printed reporters', () => {
            test('should print each one between blank lines, in the given order', () => {
                const printed = write({ reporters: [ 'text', 'text-summary', 'text-lcov', 'teamcity' ] });

                expect(printed).toHaveLength(4);
                expect(printed.every(text => text.startsWith('\n') && text.endsWith('\n'))).toBe(true);
                expect(printed[0]).toContain('File ');
                expect(printed[0]).toContain('All files');
                expect(printed[1]).toContain('Coverage summary');
                expect(printed[2]).toBe(`\n${ lcovReport(module.collector).trimEnd() }\n`);
                expect(printed[3]).toBe(`\n${ teamcityReport(module.collector) }\n`);
            });

            test('should hand its options to the text reporter', () => {
                const full = join(process.cwd(), 'fixtures', 'full.ts');
                module.collector.files.set(full, { file: full, lines: new Map([[ 1, 1 ]]), functions: new Map(), branches: new Map() });
                const [ all ] = write({ reporters: [ 'text' ] });
                const [ skipped ] = write({ reporters: [[ 'text', { skipFull: true, maxCols: 1 }]] });

                expect(all).toContain('full.ts');
                expect(skipped).not.toContain('full.ts');
                expect(skipped).toContain('a.ts');
                expect(skipped.split('\n')[2].trimEnd().endsWith('| Uncovered Line #s')).toBe(true);
            });

            test('should write a printed report to the file its options name instead of printing it', () => {
                const printed = write({ reporters: [[ 'teamcity', { file: 'teamcity.txt' }], [ 'text-lcov', { file: 'nested/lcov.txt' }]] });

                expect(printed).toEqual([]);
                expect(readFileSync(join(out, 'teamcity.txt'), 'utf8')).toBe(`${ teamcityReport(module.collector) }\n`);
                expect(readFileSync(join(out, 'nested', 'lcov.txt'), 'utf8')).toBe(`${ lcovReport(module.collector).trimEnd() }\n`);
            });

            test('should not create the folder for printed reports alone', () => {
                write({ reporters: [ 'text', 'text-summary' ] });

                expect(existsSync(out)).toBe(false);
            });
        });

        describe('the file reporters', () => {
            test('should write each one under the file name that Jest gives it', () => {
                const printed = write({ reporters: [ 'json', 'json-summary', 'lcovonly', 'clover', 'cobertura' ] });

                expect(printed).toEqual([]);
                expect(readdirSync(out).sort()).toEqual([ 'clover.xml', 'cobertura-coverage.xml', 'coverage-final.json', 'coverage-summary.json', 'lcov.info' ]);
                expect(readFileSync(join(out, 'lcov.info'), 'utf8')).toBe(lcovReport(module.collector));
                expect(readFileSync(join(out, 'coverage-summary.json'), 'utf8')).toBe(jsonSummaryReport(module.collector));
                expect(readFileSync(join(out, 'clover.xml'), 'utf8')).toContain('<coverage generated=');
                expect(readFileSync(join(out, 'cobertura-coverage.xml'), 'utf8')).toContain('<!DOCTYPE coverage SYSTEM');
                expect(Object.keys(JSON.parse(readFileSync(join(out, 'coverage-final.json'), 'utf8')))).toEqual([ file ]);
                expect(cloverReport(module.collector)).toContain('<project');
            });

            test('should write a file reporter to the file its options name', () => {
                write({ reporters: [[ 'json', { file: 'coverage.json' }], [ 'cobertura', { file: 'reports/cobertura.xml' }]] });

                expect(readdirSync(out).sort()).toEqual([ 'coverage.json', 'reports' ]);
                expect(existsSync(join(out, 'reports', 'cobertura.xml'))).toBe(true);
            });

            test('should write lcov.info and an HTML report in lcov-report for lcov', () => {
                write({ reporters: [ 'lcov' ] });

                expect(readdirSync(out).sort()).toEqual([ 'lcov-report', 'lcov.info' ]);
                expect(existsSync(join(out, 'lcov-report', 'index.html'))).toBe(true);
                expect(existsSync(join(out, 'lcov-report', 'fixtures', 'src', 'a.ts.html'))).toBe(true);
            });

            test('should write the HTML report of lcov to the subdir its options name', () => {
                write({ reporters: [[ 'lcov', { subdir: 'html' }]] });

                expect(readdirSync(out).sort()).toEqual([ 'html', 'lcov.info' ]);
                expect(existsSync(join(out, 'html', 'index.html'))).toBe(true);
            });

            test('should write the html report into the coverage folder', () => {
                write({ reporters: [ 'html' ] });

                expect(readdirSync(out).sort()).toEqual([ 'fixtures', 'index.html' ]);
                expect(readFileSync(join(out, 'index.html'), 'utf8')).toContain('<a href="fixtures/src/a.ts.html">a.ts</a>');
            });

            test('should write the html report to the subdir its options name', () => {
                write({ reporters: [[ 'html', { subdir: 'site' }]] });

                expect(readdirSync(out)).toEqual([ 'site' ]);
                expect(existsSync(join(out, 'site', 'index.html'))).toBe(true);
            });

            test('should leave out the empty files of the html report with skipEmpty', () => {
                const empty = join(process.cwd(), 'fixtures', 'empty.ts');
                module.collector.files.set(empty, { file: empty, lines: new Map(), functions: new Map(), branches: new Map() });
                write({ reporters: [[ 'html', { skipEmpty: true }]] });

                expect(existsSync(join(out, 'fixtures', 'empty.ts.html'))).toBe(false);
                expect(existsSync(join(out, 'fixtures', 'src', 'a.ts.html'))).toBe(true);
            });

            test('should write and print nothing for none', () => {
                expect(write({ reporters: [ 'none' ] })).toEqual([]);
                expect(existsSync(out)).toBe(false);
            });

            test('should write the default reporters of Jest', () => {
                const printed = write({ reporters: DefaultConfiguration.coverage.reporters });

                expect(readdirSync(out).sort()).toEqual([ 'clover.xml', 'coverage-final.json', 'lcov-report', 'lcov.info' ]);
                expect(printed).toHaveLength(1);
                expect(printed[0]).toContain('All files');
            });

            test('should resolve the coverage folder against the working folder', () => {
                configure({ reporters: [ 'json' ], directory: 'relative-out' });
                const save = xJet.spyOn(process, 'cwd').mockReturnValue(folder);
                try {
                    module.write(() => undefined);
                } finally {
                    save.mockRestore();
                }

                expect(existsSync(join(folder, 'relative-out', 'coverage-final.json'))).toBe(true);
            });
        });

        describe('the thresholds', () => {
            test('should return a message for every threshold that is not met', () => {
                configure({ thresholds: { lines: 50, functions: 50, branches: 60 } });

                expect(module.write(() => undefined)).toEqual([
                    'xJet: "global" coverage threshold for branches (60%) not met: 50%',
                    'xJet: "global" coverage threshold for lines (50%) not met: 40%'
                ]);
            });

            test('should check the thresholds of Jest\'s form with path keys', () => {
                configure({ thresholds: { global: { lines: 10 }, './fixtures/src/': { lines: -2 }, './missing/': { lines: 0 } } });

                expect(module.write(() => undefined)).toEqual([
                    'xJet: Uncovered count for lines (3) exceeds "./fixtures/src/" threshold (2)',
                    'xJet: Coverage data for ./missing/ was not found.'
                ]);
            });

            test('should return nothing when every threshold is met', () => {
                configure({ thresholds: { lines: 40, statements: 40 } });

                expect(module.write(() => undefined)).toEqual([]);
            });

            test('should return nothing without thresholds', () => {
                expect(module.write(() => undefined)).toEqual([]);
            });
        });
    });
});
