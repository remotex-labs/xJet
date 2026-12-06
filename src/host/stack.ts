/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { ErrorPayloadInterface, LocationInterface } from '@events/interfaces/events.interface';

/**
 * Imports
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { Bias, decodeVLQ, SourceService } from '@remotex-labs/xmap';

/**
 * A stack frame that points at a source file.
 *
 * @since 2.0.0
 */

export interface FrameInterface {
    /**
     * The function name, empty for anonymous code.
     *
     * @since 2.0.0
     */

    fn: string;

    /**
     * The absolute path of the file, or a `node:` specifier.
     *
     * @since 2.0.0
     */

    file: string;

    /**
     * The 1-based line.
     *
     * @since 2.0.0
     */

    line: number;

    /**
     * The 1-based column.
     *
     * @since 2.0.0
     */

    column: number;
}

/**
 * An error whose stack points at the sources.
 *
 * @since 2.0.0
 */

export interface ResolvedErrorInterface {
    /**
     * The error name, such as `AssertionError`.
     *
     * @since 2.0.0
     */

    name: string;

    /**
     * The message, colors included.
     *
     * @since 2.0.0
     */

    message: string;

    /**
     * The frames, innermost first, without xJet and Node.js frames unless verbose.
     *
     * @since 2.0.0
     */

    frames: Array<FrameInterface>;
}

/**
 * Matches one V8 frame: `at fn (file:line:column)` or `at file:line:column`.
 *
 * @since 2.0.0
 */

const FRAME = /^\s*at (?:async )?(?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;

/**
 * The folder of the xJet scripts, whose frames are hidden unless verbose.
 *
 * @since 2.0.0
 */

const INTERNAL = dirname(fileURLToPath(import.meta.url));

/**
 * Maps positions in one bundled suite back to its sources.
 *
 * @remarks
 * The source map loads on the first lookup, so a suite that passes never reads it.
 *
 * @since 2.0.0
 */

export class SourceMapper {
    /**
     * The parsed source map, `null` when it could not be read.
     *
     * @since 2.0.0
     */

    private map?: SourceService | null;

    /**
     * The raw source map, kept for {@link SourceMapper.segments}.
     *
     * @since 2.0.0
     */

    private raw?: { sources: Array<string>; mappings: string };

    /**
     * Creates a mapper for one bundled suite.
     *
     * @param script - The absolute path of the bundled script
     * @param verbose - Whether to keep the frames of xJet, Node.js, and `node_modules`
     *
     * @since 2.0.0
     */

    constructor(readonly script: string, private readonly verbose: boolean) {}

    /**
     * Maps a generated position to its source.
     *
     * @param location - The 1-based line and column in the bundled script
     * @returns The frame in the source, or `undefined` when the map has no position for it
     *
     * @since 2.0.0
     */

    position(location: LocationInterface): FrameInterface | undefined {
        const position = this.load()?.getPosition(location.line, location.column, Bias.LOWER_BOUND);
        if (!position) return undefined;

        return {
            fn: position.name ?? '',
            file: resolve(dirname(this.script), this.raw!.sources[position.sourceIndex]),
            line: position.line,
            column: position.column
        };
    }

    /**
     * Calls a function for every mapping of the bundled script, in generated order.
     *
     * @param each - Receives the 0-based generated line and column, then the source path, its 1-based line, and its 1-based column
     *
     * @remarks
     * Coverage walks every mapping once, so it decodes the VLQ string directly instead of looking up positions one by one.
     *
     * @since 2.0.0
     */

    segments(each: (line: number, column: number, source: string, sourceLine: number, sourceColumn: number) => void): void {
        if (!this.load() || !this.raw) return;

        const folder = dirname(this.script);
        const sources = this.raw.sources.map(source => resolve(folder, source));
        let sourceIndex = 0;
        let sourceLine = 0;
        let sourceColumn = 0;

        this.raw.mappings.split(';').forEach((text, line) => {
            let column = 0;
            if (!text) return;

            for (const segment of text.split(',')) {
                const values = decodeVLQ(segment);
                column += values[0];
                if (values.length < 4) continue;

                sourceIndex += values[1];
                sourceLine += values[2];
                sourceColumn += values[3];
                each(line, column, sources[sourceIndex], sourceLine + 1, sourceColumn + 1);
            }
        });
    }

    /**
     * Maps an error that the worker reported.
     *
     * @param error - The error payload
     * @returns The error with its frames pointing at the sources
     *
     * @remarks
     * Frames of the bundled script map to their sources, other frames stay as they are,
     * and unless verbose, frames inside `node:` modules, `node_modules`, and the cache are dropped.
     *
     * @since 2.0.0
     */

    resolve(error: ErrorPayloadInterface): ResolvedErrorInterface {
        const frames: Array<FrameInterface> = [];
        for (const line of (error.stack ?? '').split('\n')) {
            const match = FRAME.exec(line);
            if (!match) continue;

            const [ , fn = '', path, row, column ] = match;
            const file = path.startsWith('file://') ? fileURLToPath(path) : path;

            const frame = file === this.script
                ? this.position({ line: +row, column: +column })
                : { fn, file, line: +row, column: +column };

            if (!frame) continue;
            if (!frame.fn && fn !== 'Object.<anonymous>') frame.fn = fn;
            if (this.verbose || isUserFrame(frame.file)) frames.push(frame);
        }

        return { name: error.name, message: error.message, frames };
    }

    /**
     * Reads the source map on first use.
     *
     * @returns The parsed map, or `null` when it is missing or invalid
     *
     * @since 2.0.0
     */

    private load(): SourceService | null {
        if (this.map !== undefined) return this.map;

        try {
            const text = readFileSync(`${ this.script }.map`, 'utf8');
            this.raw = JSON.parse(text);
            this.map = new SourceService(text, this.script);
        } catch {
            this.map = null;
        }

        return this.map;
    }

}

/**
 * Checks whether a frame belongs to the project rather than to Node.js or a dependency.
 *
 * @param file - The file of the frame
 * @returns `true` for project files
 *
 * @since 2.0.0
 */

function isUserFrame(file: string): boolean {
    const path = file.replaceAll('\\', '/');

    return !file.startsWith(INTERNAL) && !path.includes('/node_modules/') && (path.startsWith('/') || /^[a-z]:\//i.test(path));
}
