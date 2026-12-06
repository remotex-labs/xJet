/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { SourceMapper } from '@providers/stack.provider';
import type { MetricsInterface, RangeInterface } from '@coverage/services/interfaces/collector-service.interface';
import type { FileCoverageInterface, FunctionCoverageInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { relative } from 'node:path';
import { readFileSync } from 'node:fs';
import { Injectable, inject } from '@remotex-labs/xinject';
import { matcher, toPosix } from '@components/glob.component';
import { tally } from '@coverage/components/metric.component';
import { ConfigurationService } from '@services/configuration.service';

/**
 * Collects V8 coverage from every suite and maps it onto the source files.
 *
 * @remarks
 * A V8 range covers a span of the bundled script with the number of times it ran,
 * and ranges nest, so the innermost range around a position gives its count.
 * Every source map segment of the script is one position:
 * its line in the source takes the highest count among its segments,
 * so a line counts as run when any of its code ran.
 * Each range of a block-covered function is a branch, the way V8 reports them,
 * and the first range of a function gives the function's count.
 * The same source bundled into several suites merges by adding the counts.
 *
 * @since 2.0.0
 */

@Injectable({
    scope: 'singleton'
})
export class CollectorService {
    /**
     * The coverage of each source file, by absolute path.
     *
     * @since 2.0.0
     */

    readonly files = new Map<string, FileCoverageInterface>();

    /**
     * Tells whether a project-relative path is reported.
     *
     * @since 2.0.0
     */

    private readonly included: (path: string) => boolean;

    /**
     * Creates the collector for the project in the working folder.
     *
     * @param cwd - The project folder that `include` and `exclude` are relative to
     *
     * @since 2.0.0
     */

    constructor(private readonly cwd: string = process.cwd()) {
        const options = inject(ConfigurationService).getValue(config => config.coverage);
        const include = matcher(options.include);
        const exclude = matcher(options.exclude);
        this.included = (path: string): boolean => !path.startsWith('..') && include(path) && !exclude(path);
    }

    /**
     * Drops everything collected, so a watch rerun starts from zero.
     *
     * @since 2.0.0
     */

    reset(): void {
        this.files.clear();
    }

    /**
     * Adds the coverage of one suite.
     *
     * @param raw - The V8 function coverage of the suite script
     * @param mapper - The source mapper of the suite
     *
     * @since 2.0.0
     */

    add(raw: Array<unknown>, mapper: SourceMapper): void {
        const functions = <Array<FunctionCoverageInterface>> raw;
        const code = readFileSync(mapper.script, 'utf8');
        const lineStarts = [ 0 ];
        for (let index = code.indexOf('\n'); index !== -1; index = code.indexOf('\n', index + 1)) lineStarts.push(index + 1);

        const allowed = new Map<string, boolean>();
        const file = (source: string): FileCoverageInterface | undefined => {
            let ok = allowed.get(source);
            if (ok === undefined) allowed.set(source, ok = this.included(toPosix(relative(this.cwd, source))));
            if (!ok) return undefined;

            let entry = this.files.get(source);
            if (!entry) this.files.set(source, entry = { file: source, lines: new Map(), functions: new Map(), branches: new Map() });

            return entry;
        };

        const ranges = functions.flatMap(fn => fn.ranges).sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
        const stack: Array<RangeInterface> = [];
        const lineCounts = new Map<FileCoverageInterface, Map<number, number>>();
        const starts: Array<{ offset: number; source: string; line: number; column: number }> = [];
        let next = 0;

        mapper.segments((line, column, source, sourceLine, sourceColumn) => {
            const offset = lineStarts[line] + column;
            starts.push({ offset, source, line: sourceLine, column: sourceColumn });

            const entry = file(source);
            if (!entry) return;

            while (next < ranges.length && ranges[next].startOffset <= offset) {
                const range = ranges[next++];
                while (stack.length && stack[stack.length - 1].endOffset <= range.startOffset) stack.pop();
                stack.push(range);
            }

            while (stack.length && stack[stack.length - 1].endOffset <= offset) stack.pop();

            const count = stack.length ? stack[stack.length - 1].count : 0;
            let counts = lineCounts.get(entry);
            if (!counts) lineCounts.set(entry, counts = new Map());
            counts.set(sourceLine, Math.max(counts.get(sourceLine) ?? 0, count));
        });

        for (const [ entry, counts ] of lineCounts) {
            for (const [ line, count ] of counts) entry.lines.set(line, (entry.lines.get(line) ?? 0) + count);
        }

        const locate = (offset: number): typeof starts[number] | undefined => {
            let low = 0;
            let high = starts.length - 1;
            while (low < high) {
                const middle = (low + high + 1) >> 1;
                if (starts[middle].offset <= offset) low = middle;
                else high = middle - 1;
            }

            const found = starts[low];
            
            return found && found.offset <= offset ? found : undefined;
        };

        for (const fn of functions) {
            // The first range of a function is its body, the others are the blocks that ran a different number of times

            fn.ranges.forEach((range, index) => {
                const position = locate(range.startOffset);
                const entry = position && file(position.source);
                if (!entry || !position) return;

                const key = `${ position.line }:${ position.column }`;
                // The script itself, the wrappers that esbuild names after a module file,
                // and the export getters it writes as `name: () => name` are not functions of the source
                const wrapper = range.startOffset === 0 && fn.functionName === '' || /\.[cm]?[jt]sx?$/.test(fn.functionName)
                    || code.slice(range.startOffset, range.endOffset) === `() => ${ fn.functionName }`;
                if (index === 0 && !wrapper) {
                    const known = entry.functions.get(key);
                    entry.functions.set(key, {
                        name: fn.functionName || '(anonymous)', line: position.line, column: position.column, count: (known?.count ?? 0) + range.count
                    });
                }

                if (fn.isBlockCoverage && index > 0) {
                    const known = entry.branches.get(key);
                    entry.branches.set(key, { line: position.line, column: position.column, count: (known?.count ?? 0) + range.count });
                }
            });
        }
    }

    /**
     * Returns the covered and total counts of a file, or of every file together.
     *
     * @param entry - The file, or `undefined` for the whole run
     * @returns The line, statement, function, and branch metrics
     *
     * @since 2.0.0
     */

    metrics(entry?: FileCoverageInterface): MetricsInterface {
        const result = { lines: { covered: 0, total: 0 }, functions: { covered: 0, total: 0 }, branches: { covered: 0, total: 0 } };
        for (const file of entry ? [ entry ] : this.files.values()) {
            for (const count of file.lines.values()) tally(result.lines, count);
            for (const { count } of file.functions.values()) tally(result.functions, count);
            for (const { count } of file.branches.values()) tally(result.branches, count);
        }

        return { ...result, statements: { ...result.lines } };
    }
}
