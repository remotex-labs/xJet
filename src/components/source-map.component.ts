/**
 * Imports
 */

import { resolve } from 'path';
import { pathToFileURL } from 'url';

/**
 * Builds the comment that carries the source map of a spec inside its script, for a debugger.
 *
 * @param map - The source map of the spec, as `buildSpecs` gives it
 * @param offset - The lines in front of the bundle in the script that runs it
 * @param url - The name that the debugger lists the script under, such as the path of the spec
 * @returns The `sourceMappingURL` comment, and the `sourceURL` comment when a name is given, or an empty string without a map
 *
 * @remarks
 * The sources of the map become absolute `file:` URLs, so a debugger binds breakpoints to the files of the project,
 * even when the script runs on another machine.
 * Each line in front of the bundle shifts the mappings down by one line, as a remote suite puts the runtime there.
 * The comment goes at the very end of the script, where the engine reads it.
 *
 * @example
 * ```ts
 * inlineSourceMap(spec.map, 3, spec.path); // '\n//# sourceMappingURL=data:application/json;base64,...\n//# sourceURL=/app/a.spec.ts\n'
 * ```
 *
 * @since 2.0.0
 */

export function inlineSourceMap(map: string, offset: number = 0, url?: string): string {
    if (!map) return '';

    const parsed = <{ sources: Array<string>; mappings: string; sourceRoot?: string }> JSON.parse(map);
    const sources = parsed.sources.map(source => pathToFileURL(resolve(process.cwd(), 'xjet', source)).href);
    const data = Buffer.from(JSON.stringify({ ...parsed, sourceRoot: undefined, sources, mappings: ';'.repeat(offset) + parsed.mappings })).toString('base64');

    return `\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${ data }\n${ url ? `//# sourceURL=${ url }\n` : '' }`;
}
