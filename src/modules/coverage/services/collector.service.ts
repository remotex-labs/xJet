/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CoverageCountsInterface, FileCoverageInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { relative } from 'node:path';
import { Injectable, inject } from '@remotex-labs/xinject';
import { matcher, toPosix } from '@components/glob.component';
import { tally } from '@coverage/components/metric.component';
import { ConfigurationService } from '@services/configuration.service';

/**
 * Collects the counters of every suite onto the source files.
 *
 * @remarks
 * The suites run code that {@link instrument} counted, so each suite hands back, per file,
 * how often each statement, function, and branch arm ran, and where each one sits in the source.
 * A line counts as often as the most-run statement that starts on it, as in Istanbul.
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
     * Tells whether a project-relative path, with `/` separators, is covered.
     *
     * @since 2.0.0
     */

    readonly included: (path: string) => boolean;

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
     * Adds the counters of one suite.
     *
     * @param files - The counters of each instrumented file that the suite loaded, by absolute path
     *
     * @since 2.0.0
     */

    add(files: Record<string, CoverageCountsInterface>): void {
        for (const [ source, { m: meta, s, f, b }] of Object.entries(files)) {
            if (!this.included(toPosix(relative(this.cwd, source)))) continue;

            let entry = this.files.get(source);
            if (!entry) this.files.set(source, entry = { file: source, lines: new Map(), functions: new Map(), branches: new Map() });

            const lines = new Map<number, number>();
            meta.s.forEach(([ line ], index) => lines.set(line, Math.max(lines.get(line) ?? 0, s[index])));
            for (const [ line, count ] of lines) entry.lines.set(line, (entry.lines.get(line) ?? 0) + count);

            meta.f.forEach(([ name, line, column ], index) => {
                const key = `${ index }`;
                entry.functions.set(key, { name, line, column, count: (entry.functions.get(key)?.count ?? 0) + f[index] });
            });

            meta.b.forEach(([ line, column ], index) => {
                const key = `${ index }`;
                entry.branches.set(key, { line, column, count: (entry.branches.get(key)?.count ?? 0) + b[index] });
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
