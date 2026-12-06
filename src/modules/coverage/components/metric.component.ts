/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { MetricInterface, MetricsInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Adds one item to a metric.
 *
 * @param metric - The metric
 * @param count - How often the item ran
 *
 * @since 2.0.0
 */

export function tally(metric: MetricInterface, count: number): void {
    metric.total++;
    if (count > 0) metric.covered++;
}

/**
 * Returns the covered share of a metric as a percentage, rounded down to two decimals.
 *
 * @param metric - The metric
 * @returns The percentage, `100` when there is nothing to cover
 *
 * @example
 * ```ts
 * percent({ covered: 1, total: 3 }); // 33.33
 * ```
 *
 * @since 2.0.0
 */

export function percent(metric: MetricInterface): number {
    return metric.total ? Math.floor(metric.covered / metric.total * 10000) / 100 : 100;
}

/**
 * Returns metrics with nothing counted yet.
 *
 * @returns The empty metrics
 *
 * @since 2.0.0
 */

export function emptyMetrics(): MetricsInterface {
    return { lines: { covered: 0, total: 0 }, statements: { covered: 0, total: 0 }, functions: { covered: 0, total: 0 }, branches: { covered: 0, total: 0 } };
}

/**
 * Adds up several sets of metrics, such as the files of one folder.
 *
 * @param list - The metrics to add
 * @returns The sum
 *
 * @since 2.0.0
 */

export function sumMetrics(list: Array<MetricsInterface>): MetricsInterface {
    const sum = emptyMetrics();
    for (const metrics of list) {
        for (const name of <Array<keyof MetricsInterface>> Object.keys(sum)) {
            sum[name].covered += metrics[name].covered;
            sum[name].total += metrics[name].total;
        }
    }

    return sum;
}

/**
 * Tells whether every metric is fully covered.
 *
 * @param metrics - The metrics
 * @returns `true` when nothing is left uncovered
 *
 * @since 2.0.0
 */

export function isFull(metrics: MetricsInterface): boolean {
    return Object.values(metrics).every((metric: MetricInterface) => metric.covered === metric.total);
}

/**
 * Picks the watermark color of a percentage, as Istanbul does: green from 80, yellow from 50, red below.
 *
 * @param value - The percentage
 * @returns `high`, `medium`, or `low`
 *
 * @since 2.0.0
 */

export function watermark(value: number): 'high' | 'medium' | 'low' {
    return value >= 80 ? 'high' : value >= 50 ? 'medium' : 'low';
}
