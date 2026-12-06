/**
 * The coverage reporters that xJet-coverage writes, with the names that Jest gives them.
 *
 * @remarks
 * Shared by the command line, which checks each name of `--coverageReporters` so a typo fails the parse,
 * and by the config and coverage code, which take the same names.
 *
 * @since 2.0.0
 */

export const COVERAGE_REPORTERS = [
    'text-summary', 'teamcity', 'json', 'text', 'cobertura', 'clover',
    'json-summary', 'lcovonly', 'html', 'none', 'text-lcov', 'lcov'
] as const;
