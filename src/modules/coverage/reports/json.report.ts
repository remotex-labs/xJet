/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { CollectorService } from '@coverage/services/collector.service';
import type { FileCoverageInterface } from '@coverage/services/interfaces/collector-service.interface';
import type { IstanbulFileCoverageInterface, IstanbulLocationInterface } from '@coverage/reports/interfaces/json-report.interface';

/**
 * Imports
 */

import { readFileSync } from 'node:fs';

/**
 * Renders the coverage as `coverage-final.json`, the Istanbul format that Jest writes.
 *
 * @param collector - The collected coverage
 * @returns The JSON text, keyed by the absolute path of each file
 *
 * @remarks
 * WebStorm and other IDEs import this file to color covered and uncovered lines in the editor.
 * Each executable line is one statement that spans the code of the line,
 * each function and branch spans from its position to the end of its line.
 *
 * @example
 * ```ts
 * writeFileSync('coverage/coverage-final.json', jsonReport(inject(CollectorService)));
 * ```
 *
 * @since 2.0.0
 */

export function jsonReport(collector: CollectorService): string {
    const files: Record<string, IstanbulFileCoverageInterface> = {};
    for (const file of collector.files.values()) files[file.file] = istanbulFile(file);

    return JSON.stringify(files);
}

/**
 * Converts the coverage of one file to the Istanbul format.
 *
 * @param file - The file coverage
 * @returns The Istanbul file coverage
 *
 * @since 2.0.0
 */

export function istanbulFile(file: FileCoverageInterface): IstanbulFileCoverageInterface {
    const text = readSource(file.file);
    const span = (line: number, column: number = firstColumn(text[line - 1])): IstanbulLocationInterface => ({
        start: { line, column },
        end: { line, column: Math.max(column, (text[line - 1] ?? '').length) }
    });

    const result: IstanbulFileCoverageInterface = { path: file.file, statementMap: {}, fnMap: {}, branchMap: {}, s: {}, f: {}, b: {} };
    [ ...file.lines ].sort(([ a ], [ b ]) => a - b).forEach(([ line, count ], id) => {
        result.statementMap[id] = span(line);
        result.s[id] = count;
    });

    [ ...file.functions.values() ].forEach((fn, id) => {
        const loc = span(fn.line, fn.column - 1);
        result.fnMap[id] = { name: fn.name, decl: loc, loc, line: fn.line };
        result.f[id] = fn.count;
    });

    [ ...file.branches.values() ].forEach((branch, id) => {
        const loc = span(branch.line, branch.column - 1);
        result.branchMap[id] = { loc, type: 'branch', locations: [ loc ], line: branch.line };
        result.b[id] = [ branch.count ];
    });

    return result;
}

/**
 * Reads the lines of a source file.
 *
 * @param path - The absolute path
 * @returns The lines, or an empty list when the file is gone
 *
 * @since 2.0.0
 */

function readSource(path: string): Array<string> {
    try {
        return readFileSync(path, 'utf8').split(/\r?\n/);
    } catch {
        return [];
    }
}

/**
 * Returns the column of the first character that is not whitespace.
 *
 * @param line - The line text
 * @returns The 0-based column, `0` for a blank or missing line
 *
 * @since 2.0.0
 */

function firstColumn(line: string = ''): number {
    const column = line.search(/\S/);

    return column < 0 ? 0 : column;
}
