/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { CoverageThresholdInterface } from '@interfaces/configuration.interface';
import type { FileCoverageInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { relative, resolve } from 'node:path';
import { isGlob, matcher, toPosix } from '@components/glob.component';
import { percent, sumMetrics } from '@coverage/components/metric.component';

/**
 * The metrics a threshold can set.
 *
 * @since 2.0.0
 */

const METRICS = [ 'statements', 'branches', 'functions', 'lines' ] as const;

/**
 * Checks the coverage against its thresholds, the way Jest checks `coverageThreshold`.
 *
 * @param collector - The collected coverage
 * @param thresholds - One set of minimums for the run, or Jest's form with `global` and more keys
 * @param cwd - The project folder that path keys are relative to
 * @returns A message for every minimum that is not met, empty when all are
 *
 * @remarks
 * - A key that is a glob checks each matching file on its own.
 * - A key that is a path checks the files of that folder, or that file, together.
 * - `global` checks every file that no other key took.
 * - A positive minimum is a percentage; a negative one is the most items that may stay uncovered.
 * - A key that matches no file is a failure too, as in Jest.
 *
 * @example
 * ```ts
 * checkThresholds(collector, { global: { lines: 90 }, './src/core/': { branches: -2 } });
 * // [ 'xJet: "global" coverage threshold for lines (90%) not met: 85.71%' ]
 * ```
 *
 * @since 2.0.0
 */

export function checkThresholds(
    collector: CollectorService, thresholds: CoverageThresholdInterface | Record<string, CoverageThresholdInterface> = {}, cwd: string = process.cwd()
): Array<string> {
    const groups = <Record<string, CoverageThresholdInterface>> (METRICS.some(metric => metric in thresholds) ? { global: thresholds } : thresholds);
    const files = [ ...collector.files.values() ];
    const taken = new Set<FileCoverageInterface>();
    const failures: Array<string> = [];
    const path = (file: FileCoverageInterface): string => toPosix(relative(cwd, file.file));

    for (const [ key, minimums ] of Object.entries(groups)) {
        if (key === 'global') continue;

        if (isGlob(key)) {
            const isMatch = matcher([ key.replace(/^\.\//, '') ]);
            const matched = files.filter(file => isMatch(path(file)));
            if (matched.length === 0) failures.push(`xJet: Coverage data for ${ key } was not found.`);
            for (const file of matched) {
                taken.add(file);
                failures.push(...check(path(file), collector.metrics(file), minimums));
            }

            continue;
        }

        const target = resolve(cwd, key);
        const matched = files.filter(file => file.file === target || file.file.startsWith(target.endsWith('/') ? target : `${ target }/`));
        if (matched.length === 0) {
            failures.push(`xJet: Coverage data for ${ key } was not found.`);
            continue;
        }

        for (const file of matched) taken.add(file);
        failures.push(...check(key, sumMetrics(matched.map(file => collector.metrics(file))), minimums));
    }

    if (groups.global) {
        const rest = files.filter(file => !taken.has(file)).map(file => collector.metrics(file));
        failures.unshift(...check('global', sumMetrics(rest), groups.global));
    }

    return failures;
}

/**
 * Checks one set of metrics against its minimums.
 *
 * @param name - The name of the threshold, for the messages
 * @param metrics - The metrics
 * @param minimums - The minimums
 * @returns A message for every minimum that is not met
 *
 * @since 2.0.0
 */

function check(name: string, metrics: MetricsInterface, minimums: CoverageThresholdInterface): Array<string> {
    const failures: Array<string> = [];
    for (const metric of METRICS) {
        const minimum = minimums[metric];
        if (minimum === undefined) continue;

        const { covered, total } = metrics[metric];
        if (minimum >= 0) {
            const actual = percent(metrics[metric]);
            if (actual < minimum) failures.push(`xJet: "${ name }" coverage threshold for ${ metric } (${ minimum }%) not met: ${ actual }%`);
        } else if (total - covered > -minimum) {
            failures.push(`xJet: Uncovered count for ${ metric } (${ total - covered }) exceeds "${ name }" threshold (${ -minimum })`);
        }
    }

    return failures;
}
