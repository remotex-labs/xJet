/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { LocationInterface } from '@events/interfaces/events.interface';

/**
 * The file name that the suite script runs under, which marks its frames in a stack.
 *
 * @since 2.0.0
 */

let scriptFile = '';

/**
 * Sets the file name of the suite script, before the script runs.
 *
 * @param file - The absolute path that the script was compiled with
 *
 * @since 2.0.0
 */

export function setScriptFile(file: string): void {
    scriptFile = file;
}

/**
 * Finds the first frame of the current stack that lies in the suite script.
 *
 * @returns The line and column of that frame, or `undefined` when no frame lies in the script
 *
 * @remarks
 * The registration and log functions call this to remember where the user wrote the call.
 * The host maps the position back to the TypeScript source through the suite's source map.
 *
 * @since 2.0.0
 */

export function callSite(): LocationInterface | undefined {
    const stack = new Error().stack ?? '';
    for (const line of stack.split('\n')) {
        if (!line.includes(scriptFile)) continue;
        const match = /:(\d+):(\d+)\)?$/.exec(line);
        if (match) return { line: Number(match[1]), column: Number(match[2]) };
    }

    return undefined;
}
