/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { percent } from '@coverage/components/metric.component';

/**
 * Renders the coverage as `coverage-summary.json`, the format of Jest's `json-summary` reporter.
 *
 * @param collector - The collected coverage
 * @returns The JSON text: `total`, then one entry per file by absolute path,
 * each with `total`, `covered`, `skipped`, and `pct` for lines, statements, functions, and branches
 *
 * @since 2.0.0
 */

export function jsonSummaryReport(collector: CollectorService): string {
    const summary: Record<string, unknown> = { total: summarize(collector.metrics()) };
    for (const file of collector.files.values()) summary[file.file] = summarize(collector.metrics(file));

    return JSON.stringify(summary);
}

/**
 * Converts metrics to the Istanbul summary shape.
 *
 * @param metrics - The metrics
 * @returns The summary of each metric
 *
 * @since 2.0.0
 */

function summarize(metrics: MetricsInterface): Record<string, { total: number; covered: number; skipped: number; pct: number }> {
    return Object.fromEntries(Object.entries(metrics).map(([ name, metric ]) => [ name, { total: metric.total, covered: metric.covered, skipped: 0, pct: percent(metric) }]));
}
