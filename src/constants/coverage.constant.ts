/**
 * The coverage reporters that xJet-coverage writes, with the names that Jest gives them.
 *
 * @remarks
 * Shared by the command line, which checks each name of `--coverageReporters` so a typo fails the parse,
 * and by the config and coverage code, which take the same names.
 *
 * @example
 * ```ts
 * COVERAGE_REPORTERS.includes('lcov'); // true
 * ```
 *
 * @since 2.0.0
 */

export const COVERAGE_REPORTERS = [
    'text-summary', 'teamcity', 'json', 'text', 'cobertura', 'clover',
    'json-summary', 'lcovonly', 'html', 'none', 'text-lcov', 'lcov'
] as const;

/**
 * The files that coverage always leaves out, which `coverageExclude` adds to.
 *
 * @remarks
 * Dependencies, build output, the coverage report itself, the xJet config folder, specs, tests, type declarations,
 * and config files are never the code that a project measures, so no project has to list them.
 * Each glob matches the path of a file relative to the project.
 *
 * @example
 * ```ts
 * COVERAGE_EXCLUDE.includes('dist/**'); // true
 * ```
 *
 * @since 2.0.0
 */

export const COVERAGE_EXCLUDE = [ '**/node_modules/**', 'dist/**', 'coverage/**', 'xJet/**', '**/*.spec.*', '**/*.test.*', '**/*.d.ts', '**/*.config.*', '**/config.*' ] as const;
