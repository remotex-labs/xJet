/**
 * Type-only imports erased during TypeScript compilation.
 */

import type { Loader, Plugin } from 'esbuild';
import type { CoverageMetaInterface } from '@coverage/services/interfaces/collector-service.interface';

/**
 * Imports
 */

import { readFile } from 'node:fs/promises';
import { basename, relative } from 'node:path';
import { parseSync, visitorKeys } from 'oxc-parser';
import { encodeArrayVLQ, toPosix } from '@remotex-labs/xmap';
import { COVERAGE_GLOBAL } from '@constants/coverage.constant';

/**
 * A node of the ESTree that oxc returns, with its UTF-16 offsets.
 *
 * @since 2.0.0
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the walker reads each node by its visitor keys
type NodeType = { type: string; start: number; end: number } & Record<string, any>;

/**
 * The function every counter calls; it returns the counters of its file.
 *
 * @since 2.0.0
 */

const COUNTERS = '__xJetCov';

/**
 * The files the coverage plugin may instrument.
 *
 * @since 2.0.0
 */

const SCRIPT = /\.[cm]?[jt]sx?$/;

/**
 * Adds counters to a source file, so the code counts its own statements, functions, and branches as it runs.
 *
 * @param code - The source code
 * @param file - The absolute path of the file, the key of its counters
 * @returns The instrumented code, with an inline source map back to the original, or the code as it is when it does not parse
 *
 * @remarks
 * The code is parsed with oxc, a native parser. The counters are plain JavaScript on `globalThis`,
 * so the coverage works on any engine that runs the suite, local or remote. Each counter's source position
 * is recorded at build time and travels with the counts, so the host needs no source map to read them.
 *
 * Only whole statements and expressions get text around them, and no line breaks are added,
 * so lines stay where they were; the inline source map moves every token back to its original column.
 *
 * @example
 * ```ts
 * instrument('export const sign = (n: number) => n < 0 ? -1 : 1;', '/project/src/sign.ts');
 * ```
 *
 * @since 2.0.0
 */

export function instrument(code: string, file: string): string {
    const { program, errors } = parseSync(file, code);
    if (errors.length) return code;

    const starts = lineStarts(code);
    const meta: CoverageMetaInterface = { s: [], f: [], b: [] };
    const inserts: Array<{ at: number; text: string }> = [];

    const at = (position: number): [ number, number ] => {
        const line = lineOf(starts, position);

        return [ line + 1, position - starts[line] + 1 ];
    };

    const statement = (node: NodeType): string => `${ COUNTERS }().s[${ meta.s.push(at(node.start)) - 1 }]++;`;
    const branch = (node: NodeType): string => `${ COUNTERS }().b[${ meta.b.push(at(node.start)) - 1 }]++`;

    // Text that opens before the children of a node and closes after them, so nested insertions nest in the right order
    const visit = (node: NodeType, parent?: NodeType): void => {
        if (skipped(node)) return;
        const after: Array<{ at: number; text: string }> = [];
        const open = (position: number, text: string): number => inserts.push({ at: position, text });
        const close = (position: number, text: string): number => after.push({ at: position, text });
        const arms = (...nodes: Array<NodeType>): void => {
            for (const arm of nodes) {
                open(arm.start, `(${ branch(arm) }, `);
                close(arm.end, ')');
            }
        };

        const wrap = (body: NodeType, head = ''): void => {
            if (body.type === 'BlockStatement') {
                if (head) open(body.start + 1, `${ head };`);

                return;
            }

            open(body.start, `{ ${ head ? `${ head };` : '' }${ statement(body) } `);
            close(body.end, ' }');
        };

        const list = LISTS[node.type];
        if (list) {
            if (node.type === 'SwitchCase') open(node.consequent[0]?.start ?? node.end, `${ branch(node) };`);
            for (const child of node[list]) if (counted(child)) open(child.start, statement(child));
        }

        if (FUNCTIONS.has(node.type) && node.body) {
            const owner = parent && OWNERS.has(parent.type) && parent.value === node ? parent : node;
            const counter = `${ COUNTERS }().f[${ meta.f.push([ functionName(node, parent), ...at(owner.start) ]) - 1 }]++`;
            if (node.body.type === 'BlockStatement') open(node.body.start + 1, `${ counter };`);
            else {
                open(node.body.start, `(${ counter }, `);
                close(node.body.end, ')');
            }
        }

        if (node.type === 'IfStatement') {
            wrap(node.consequent, branch(node.consequent));
            if (node.alternate) wrap(node.alternate, branch(node.alternate));
            else close(node.end, ` else { ${ branch(node) }; }`);
        } else if (LOOPS.has(node.type)) wrap(node.body);
        else if (node.type === 'ConditionalExpression') arms(node.consequent, node.alternate);
        else if (node.type === 'LogicalExpression') arms(node.left, node.right);

        for (const key of visitorKeys[node.type] ?? []) {
            for (const child of [ node[key] ].flat()) if (child?.type) visit(child, node);
        }

        inserts.push(...after);
    };

    visit(<NodeType> <unknown> program);
    if (!meta.s.length && !meta.f.length) return code;

    // A function declaration hoists, so a counter works even in code that runs before the line that would define it,
    // and the call after it registers the file when it loads, so a file whose functions never run still counts as uncovered
    const init = `{ m: ${ JSON.stringify(meta) }, s: Array(${ meta.s.length }).fill(0), f: Array(${ meta.f.length }).fill(0), b: Array(${ meta.b.length }).fill(0) }`;
    const table = `(globalThis.${ COVERAGE_GLOBAL } || (globalThis.${ COVERAGE_GLOBAL } = {}))`;
    const helper = `\n${ COUNTERS }();\nfunction ${ COUNTERS }() { return ${ COUNTERS }.c || (${ COUNTERS }.c = ${ table }[${ JSON.stringify(file) }] = ${ init }); }\n`;

    return `${ apply(code, inserts) }${ helper }${ sourceMap(code, file, starts, inserts) }`;
}

/**
 * Returns the esbuild plugin that instruments the files coverage includes.
 *
 * @param included - Whether a path, relative to the working folder and with `/` separators, is covered
 * @param cwd - The working folder
 * @returns The plugin
 *
 * @since 2.0.0
 */

export function coveragePlugin(included: (path: string) => boolean, cwd: string = process.cwd()): Plugin {
    return {
        name: 'xjet-coverage',
        setup(build): void {
            build.onLoad({ filter: SCRIPT, namespace: 'file' }, async args => {
                const path = toPosix(relative(cwd, args.path));
                if (args.path.endsWith('.d.ts') || path.startsWith('..') || !included(path)) return undefined;

                return { contents: instrument(await readFile(args.path, 'utf8'), args.path), loader: loader(args.path) };
            });
        }
    };
}

/**
 * The nodes that hold a list of statements, and the key of the list.
 *
 * @since 2.0.0
 */

const LISTS: Record<string, string> = { Program: 'body', BlockStatement: 'body', StaticBlock: 'body', SwitchCase: 'consequent' };

/**
 * The functions, whose bodies count each call.
 *
 * @since 2.0.0
 */

const FUNCTIONS = new Set([ 'FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression' ]);

/**
 * The nodes whose value function takes their name and position: methods, accessors, and class fields.
 *
 * @since 2.0.0
 */

const OWNERS = new Set([ 'MethodDefinition', 'Property', 'PropertyDefinition', 'AccessorProperty' ]);

/**
 * The loops, whose body runs as a block.
 *
 * @since 2.0.0
 */

const LOOPS = new Set([ 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement' ]);

/**
 * The declarations that hold no code that runs.
 *
 * @since 2.0.0
 */

const TYPES = new Set([ 'TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSEnumDeclaration', 'TSModuleDeclaration', 'TSDeclareFunction' ]);

/**
 * The statements that never count: imports, re-exports, and declarations that run nothing.
 *
 * @since 2.0.0
 */

const UNCOUNTED = new Set([ 'ImportDeclaration', 'ExportAllDeclaration', 'TSImportEqualsDeclaration', 'FunctionDeclaration', 'ClassDeclaration', 'EmptyStatement' ]);

/**
 * Tells whether a node holds no code that runs: types, ambient declarations, and enums.
 *
 * @param node - The node
 * @returns `true` to leave the node and its children alone
 *
 * @since 2.0.0
 */

function skipped(node: NodeType): boolean {
    return TYPES.has(node.type) || node.declare === true;
}

/**
 * Tells whether a statement in a list counts as a statement, as Istanbul counts them.
 *
 * @param node - The statement
 * @returns `false` for imports, re-exports, declarations that run nothing, and directives such as `'use strict'`
 *
 * @since 2.0.0
 */

function counted(node: NodeType): boolean {
    if (skipped(node) || UNCOUNTED.has(node.type) || node.directive) return false;
    if (node.type === 'ExportNamedDeclaration') return !!node.declaration && counted(node.declaration);
    if (node.type === 'ExportDefaultDeclaration') return !UNCOUNTED.has(node.declaration.type);

    return true;
}

/**
 * Returns the name of a function: its own, the variable, property, or method it is assigned to, or `(anonymous)`.
 *
 * @param node - The function
 * @param parent - The node that holds it
 * @returns The name
 *
 * @since 2.0.0
 */

function functionName(node: NodeType, parent?: NodeType): string {
    if (parent?.kind === 'constructor') return 'constructor';
    const assigned = parent?.type === 'VariableDeclarator' ? parent.id : OWNERS.has(parent?.type ?? '') && !parent!.computed ? parent!.key : undefined;
    const named = node.id ?? assigned;

    if (named?.type === 'PrivateIdentifier') return `#${ named.name }`;

    return named?.type === 'Identifier' ? named.name : '(anonymous)';
}

/**
 * Returns the offset where each line of the code starts.
 *
 * @param code - The code
 * @returns The offsets, the first one `0`
 *
 * @since 2.0.0
 */

function lineStarts(code: string): Array<number> {
    const starts = [ 0 ];
    for (let index = code.indexOf('\n'); index !== -1; index = code.indexOf('\n', index + 1)) starts.push(index + 1);

    return starts;
}

/**
 * Returns the 0-based line of an offset.
 *
 * @param starts - The offsets where the lines start
 * @param position - The offset
 * @returns The line
 *
 * @since 2.0.0
 */

function lineOf(starts: Array<number>, position: number): number {
    let [ low, high ] = [ 0, starts.length - 1 ];
    while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (starts[middle] <= position) low = middle;
        else high = middle - 1;
    }

    return low;
}

/**
 * Applies the insertions to the code, in the order they were made at each position.
 *
 * @param code - The code
 * @param inserts - The insertions
 * @returns The new code
 *
 * @since 2.0.0
 */

function apply(code: string, inserts: Array<{ at: number; text: string }>): string {
    let out = '';
    let last = 0;
    for (const { at, text } of [ ...inserts ].sort((a, b) => a.at - b.at)) {
        out += code.slice(last, at) + text;
        last = at;
    }

    return out + code.slice(last);
}

/**
 * Builds the inline source map from the instrumented code back to the original.
 *
 * @param code - The original code
 * @param file - The path of the file
 * @param starts - The offsets where the lines start
 * @param inserts - The insertions, none of which holds a line break
 * @returns The `sourceMappingURL` comment
 *
 * @remarks
 * Lines never move, so each line maps every word and symbol to its original column,
 * shifted by the text inserted before it on the same line. esbuild chains this map into the bundle's map.
 *
 * @since 2.0.0
 */

function sourceMap(code: string, file: string, starts: Array<number>, inserts: Array<{ at: number; text: string }>): string {
    const added = new Map<number, Array<[ number, number ]>>();
    for (const { at, text } of inserts) {
        const line = lineOf(starts, at);
        added.set(line, [ ...added.get(line) ?? [], [ at - starts[line], text.length ]]);
    }

    let previousLine = 0;
    let previousColumn = 0;
    const mappings = code.split('\n').map((text, line) => {
        let generated = 0;
        const shifts = added.get(line) ?? [];

        return [ ...text.matchAll(/[\w$]+|\S/g) ].map(({ index }) => {
            const column = index + shifts.reduce((sum, [ at, length ]) => sum + (at <= index ? length : 0), 0);
            const segment = encodeArrayVLQ([ column - generated, 0, line - previousLine, index - previousColumn ]);
            [ generated, previousLine, previousColumn ] = [ column, line, index ];

            return segment;
        }).join(',');
    }).join(';');

    const map = { version: 3, sources: [ basename(file) ], sourcesContent: [ code ], names: [], mappings };

    return `//# sourceMappingURL=data:application/json;base64,${ Buffer.from(JSON.stringify(map)).toString('base64') }\n`;
}

/**
 * Returns the esbuild loader of a file, from its extension.
 *
 * @param file - The path
 * @returns The loader
 *
 * @since 2.0.0
 */

function loader(file: string): Loader {
    return <Loader> /\.[cm]?([jt]sx?)$/.exec(file)![1];
}
