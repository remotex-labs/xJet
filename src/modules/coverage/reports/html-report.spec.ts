/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { FileCoverageInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { forceInject } from '@remotex-labs/xinject';
import { htmlReport } from '@coverage/reports/html.report';
import { CollectorService } from '@coverage/services/collector.service';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

/**
 * Tests
 */

const entry = (file: string, lines: Array<[ number, number ]>, functions: Array<number> = [], branches: Array<number> = []): FileCoverageInterface => ({
    file,
    lines: new Map(lines),
    functions: new Map(functions.map((count, index) => [ `${ index + 1 }:1`, { name: `f${ index }`, line: index + 1, column: 1, count }])),
    branches: new Map(branches.map((count, index) => [ `${ index + 1 }:2`, { line: index + 1, column: 2, count }]))
});

describe('htmlReport', () => {
    let cwd: string;
    let out: string;
    let collector: CollectorService;

    const source = (name: string, content: string): string => {
        const path = join(cwd, name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, content);

        return path;
    };

    const read = (name: string): string => readFileSync(join(out, name), 'utf8');

    beforeEach(() => {
        cwd = mkdtempSync(join(tmpdir(), 'xjet-html-report-'));
        out = join(cwd, 'coverage', 'html');
        collector = forceInject(CollectorService, cwd);

        const math = source('src/math.ts', 'export const a = 1;\nexport const b = a < 2 && "x";\n\nexport const c = 3;');
        const root = source('root.ts', 'export const r = 1;');
        collector.files.set(math, entry(math, [[ 1, 2 ], [ 2, 1 ], [ 4, 0 ]], [ 1 ], [ 1, 0 ]));
        collector.files.set(root, entry(root, [[ 1, 1 ]]));
    });

    afterEach(() => {
        rmSync(cwd, { recursive: true, force: true });
    });

    test('should write an index and a page per file at its relative path', () => {
        htmlReport(collector, out, {}, cwd);

        expect(existsSync(join(out, 'index.html'))).toBe(true);
        expect(existsSync(join(out, 'src', 'math.ts.html'))).toBe(true);
        expect(existsSync(join(out, 'root.ts.html'))).toBe(true);
    });

    test('should write complete pages with their titles', () => {
        htmlReport(collector, out, {}, cwd);

        expect(read('index.html').startsWith('<!doctype html><html lang="en"><head><meta charset="utf-8">')).toBe(true);
        expect(read('index.html')).toContain('<title>Coverage report</title>');
        expect(read('index.html').endsWith('</body></html>\n')).toBe(true);
        expect(read('src/math.ts.html')).toContain('<title>src/math.ts</title>');
    });

    test('should summarize the run above the index table', () => {
        htmlReport(collector, out, {}, cwd);

        expect(read('index.html')).toContain(
            '<h1>All files</h1><p class="summary"><span><strong>75%</strong> statements 3/4</span><span><strong>50%</strong> branches 1/2</span>'
            + '<span><strong>100%</strong> functions 1/1</span><span><strong>75%</strong> lines 3/4</span></p>'
        );
    });

    test('should list a folder row before its files, colored by watermark', () => {
        htmlReport(collector, out, {}, cwd);
        const index = read('index.html');

        expect(index).toContain(
            '<tr><td class="medium"><strong>src/</strong></td><td class="medium">66.66% <small>(2/3)</small></td>'
            + '<td class="medium">50% <small>(1/2)</small></td><td class="high">100% <small>(1/1)</small></td>'
            + '<td class="medium">66.66% <small>(2/3)</small></td></tr>'
            + '<tr><td class="medium">&nbsp;&nbsp;<a href="src/math.ts.html">math.ts</a></td>'
        );
    });

    test('should list a file of the project folder without a folder row or an indent', () => {
        htmlReport(collector, out, {}, cwd);

        expect(read('index.html')).toContain('<tr><td class="high"><a href="root.ts.html">root.ts</a></td><td class="high">100% <small>(1/1)</small></td>');
        expect(read('index.html')).not.toContain('<strong>/</strong>');
    });

    test('should mark a fully covered row high even with nothing to cover', () => {
        const empty = source('lib/empty.ts', '');
        collector.files.set(empty, entry(empty, []));
        htmlReport(collector, out, {}, cwd);

        expect(read('index.html')).toContain('<tr><td class="high"><strong>lib/</strong></td><td class="high">100% <small>(0/0)</small></td>');
    });

    test('should show every source line with its count, run lines as hit and lines that never ran as miss', () => {
        htmlReport(collector, out, {}, cwd);
        const page = read('src/math.ts.html');

        expect(page).toContain('<tr class="hit"><td class="n">1</td><td class="c">2×</td><td><pre>export const a = 1;</pre></td></tr>');
        expect(page).toContain('<tr class="hit"><td class="n">2</td><td class="c">1×</td><td><pre>export const b = a &lt; 2 &amp;&amp; &quot;x&quot;;</pre></td></tr>');
        expect(page).toContain('<tr class=""><td class="n">3</td><td class="c"></td><td><pre> </pre></td></tr>');
        expect(page).toContain('<tr class="miss"><td class="n">4</td><td class="c">0×</td><td><pre>export const c = 3;</pre></td></tr>');
    });

    test('should link a file page back to the index across its folders', () => {
        htmlReport(collector, out, {}, cwd);

        expect(read('src/math.ts.html')).toContain('<p><a href="../index.html">All files</a> / src/math.ts</p>');
        expect(read('root.ts.html')).toContain('<p><a href="index.html">All files</a> / root.ts</p>');
    });

    test('should say so on the page of a source that cannot be read', () => {
        const gone = join(cwd, 'gone.ts');
        collector.files.set(gone, entry(gone, [[ 1, 0 ]]));
        htmlReport(collector, out, {}, cwd);

        expect(read('gone.ts.html')).toContain('<pre>(the source file could not be read)</pre>');
    });

    test('should leave out the files with nothing to cover with skipEmpty', () => {
        const empty = source('lib/empty.ts', '');
        collector.files.set(empty, entry(empty, []));
        htmlReport(collector, out, { skipEmpty: true }, cwd);

        expect(existsSync(join(out, 'lib', 'empty.ts.html'))).toBe(false);
        expect(read('index.html')).not.toContain('lib/');
    });

    test('should escape the paths it links to', () => {
        const odd = source('a&b.ts', 'x');
        collector.files.set(odd, entry(odd, [[ 1, 1 ]]));
        htmlReport(collector, out, {}, cwd);

        expect(read('index.html')).toContain('<a href="a&amp;b.ts.html">a&amp;b.ts</a>');
        expect(existsSync(join(out, 'a&b.ts.html'))).toBe(true);
    });

    test('should write only the index for an empty run', () => {
        htmlReport(forceInject(CollectorService, cwd), out, {}, cwd);

        expect(read('index.html')).toContain('<strong>100%</strong> statements 0/0');
        expect(existsSync(join(out, 'root.ts.html'))).toBe(false);
    });
});
