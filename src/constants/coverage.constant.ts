/**
 * The global that holds the coverage counters of every instrumented file, by file.
 *
 * @remarks
 * Instrumented code writes it and the runtime of the suite sends it back, on any engine.
 *
 * @since 2.0.0
 */

export const COVERAGE_GLOBAL = '__xJetCoverage';
