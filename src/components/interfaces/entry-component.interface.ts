/**
 * The fields of `import.meta` that tell whether a file runs as the command.
 *
 * @remarks
 * Both are optional: `main` exists only from Node.js 24.2 and 22.18,
 * and a CommonJS build has an empty `import.meta`.
 *
 * @since 2.0.0
 */

export interface EntryMetaInterface {
    /**
     * Whether Node.js was started with this file, set on an ES module by Node.js 24.2 and 22.18 and later.
     *
     * @since 2.0.0
     */

    main?: boolean;

    /**
     * The `file:` URL of the module.
     *
     * @since 2.0.0
     */

    url?: string;
}
