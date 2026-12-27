/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface } from '@components/interfaces/protocol-component.interface';
import type { FrameInterface, ResolvedErrorInterface } from '@providers/interfaces/stack-provider.interface';

/**
 * Imports
 */

import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';
import { Bias, SourceService } from '@remotex-labs/xmap';
import { parseErrorStack } from '@remotex-labs/xmap/parser.component';

/**
 * Maps the locations and error stacks of one suite back to the sources, with the source map of its bundle.
 *
 * @remarks
 * A frame in the bundle maps through the source map, and any other frame keeps its own place.
 * The frames of xJet itself, of `node_modules`, and of Node.js are left out unless `verbose` is set,
 * so a failure shows the lines of the project.
 * The source map is parsed on first use and kept for the rest of the suite.
 *
 * @example
 * ```ts
 * const stack = new StackProvider(spec.map, spec.path, false);
 * const { frames } = stack.resolve(error);
 * frames; // [ { fn: 'reads', file: '/app/src/a.spec.ts', line: 12, column: 9 } ]
 * ```
 *
 * @since 2.0.0
 */

export class StackProvider {
    /**
     * The source map service, `null` when the map does not parse, absent before the first use.
     *
     * @since 2.0.0
     */

    private source?: SourceService | null;

    /**
     * Creates the provider of one suite.
     *
     * @param map - The source map of the bundle, as JSON
     * @param file - The filename that the bundle ran under, which its frames name
     * @param verbose - Whether to keep the frames of xJet, `node_modules`, and Node.js
     * @param offset - The lines in front of the bundle in the script that ran, which a remote suite adds
     *
     * @remarks
     * A frame whose file is `file` is a frame of the bundle, and every other frame keeps its own place.
     * Creating it reads nothing, since the map is parsed on first use.
     *
     * @example
     * ```ts
     * const stack = new StackProvider(spec.map, spec.path, false); // a local suite, without an offset
     * ```
     *
     * @since 2.0.0
     */

    constructor(private readonly map: string, private readonly file: string, private readonly verbose: boolean, private readonly offset: number = 0) {}

    /**
     * Maps a line and column of the bundle to the sources.
     *
     * @param line - The line in the bundle, counted from 1, where `0` means unknown
     * @param column - The column in the bundle, counted from 1
     * @returns The frame in the sources, or `undefined` when the map does not cover it
     *
     * @remarks
     * The position takes the nearest mapping at or before the column,
     * and the name of the frame is the name that the source map gives it, empty when there is none.
     * The caller takes off the offset first, so `line` is a line of the bundle itself.
     *
     * @example
     * ```ts
     * stack.position(40, 5); // { fn: '', file: '/app/src/a.spec.ts', line: 12, column: 5 }
     * ```
     *
     * @since 2.0.0
     */

    position(line: number, column: number): FrameInterface | undefined {
        const position = line > 0 ? this.service()?.getPosition(line, column, Bias.LOWER_BOUND) : undefined;
        if (!position) return undefined;

        return { fn: position.name ?? '', file: resolve(process.cwd(), position.source), line: position.line, column: position.column };
    }

    /**
     * Maps the stack of an error to the sources.
     *
     * @param error - The error as the protocol sent it
     * @returns The error with its frames
     *
     * @remarks
     * The stack is parsed with xmap, and each frame of the bundle goes through {@link StackProvider.position},
     * after the lines that a remote suite adds in front of the bundle are taken off.
     * A spec that did not build has no map, so its frames, the places of its build errors, stay as they are.
     * The compared values pass through, and each cause is resolved the same way.
     *
     * @example
     * ```ts
     * stack.resolve({ name: 'Error', message: 'x', stack: 'Error: x\n    at /app/src/a.spec.ts:40:5' });
     * // { name: 'Error', message: 'x', frames: [ { fn: '', file: '/app/src/a.spec.ts', line: 12, column: 5 } ] }
     * ```
     *
     * @since 2.0.0
     */

    resolve(error: ErrorPayloadInterface): ResolvedErrorInterface {
        const frames: Array<FrameInterface> = [];
        for (const { functionName = '', fileName, line, column } of parseErrorStack(error.stack).stack) {
            if (!fileName || line === undefined || column === undefined) continue;

            const fn = functionName.replace(/^async /, '');
            const file = fileName.startsWith('file:') ? fileURLToPath(fileName) : fileName;
            const frame = file === this.file && this.map ? this.position(line - this.offset, column) : { fn, file, line, column };
            if (!frame) continue;

            if (!frame.fn && fn !== 'Object.<anonymous>') frame.fn = fn;
            if (this.verbose || isProjectFile(frame.file)) frames.push(frame);
        }

        const { name, message, expected, actual, causes } = error;

        return { name, message, frames, ...expected === undefined ? {} : { expected, actual }, ...causes ? { causes: causes.map(cause => this.resolve(cause)) } : {} };
    }

    /**
     * Returns the source map service, reading the map on first use.
     *
     * @returns The service, or `null` when the map is empty or does not parse
     *
     * @remarks
     * The sources of the map are relative to the folder that `buildSpecs` builds into, `xjet` in the working directory,
     * and xmap gives each one relative to the working directory once it knows where the bundle sits.
     *
     * @since 2.0.0
     */

    private service(): SourceService | null {
        if (this.source !== undefined) return this.source;

        try {
            return this.source = new SourceService(this.map, join(process.cwd(), 'xjet', 'bundle.js'));
        } catch {
            return this.source = null;
        }
    }
}

/**
 * Tells whether a file belongs to the project, rather than to xJet, a package, or Node.js.
 *
 * @param file - The absolute path of the file
 * @returns Whether it is a file of the project
 *
 * @remarks
 * A path that is not absolute, such as `node:internal/...` or the runtime script, is never the project's.
 *
 * @since 2.0.0
 */

function isProjectFile(file: string): boolean {
    const path = file.replaceAll('\\', '/');
    const xjet = join(dirname(fileURLToPath(import.meta.url)), '/');

    return !file.startsWith(xjet) && !path.includes('/node_modules/') && (path.startsWith('/') || /^[a-z]:\//i.test(path));
}
