/**
 * Escapes text for an XML attribute or element, dropping the characters that XML forbids.
 *
 * @param text - The text
 * @returns The escaped text
 *
 * @remarks
 * The control characters below space, other than tab, line feed, and carriage return, are dropped,
 * since XML 1.0 has no way to write them, even as an entity.
 * The five characters with a meaning in XML become their entities, so the result is safe in either place.
 *
 * @example
 * ```ts
 * escapeXml('a < b & "c"'); // 'a &lt; b &amp; &quot;c&quot;'
 * ```
 *
 * @since 2.0.0
 */

export function escapeXml(text: string): string {
    const entities: Record<string, string> = { '&': '&amp;', '"': '&quot;', '\'': '&apos;', '<': '&lt;', '>': '&gt;' };

     
    return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&"'<>]/g, char => entities[char]);
}

/**
 * Formats XML attributes, escaping each value and leaving out the undefined ones.
 *
 * @param values - The attributes by name
 * @returns The attributes, each with a leading space
 *
 * @remarks
 * A number is written as its string, and the attributes keep the order of `values`.
 *
 * @example
 * ```ts
 * xmlAttributes({ name: 'reads', time: 0.01, file: undefined }); // ' name="reads" time="0.01"'
 * ```
 *
 * @since 2.0.0
 */

export function xmlAttributes(values: Record<string, string | number | undefined>): string {
    return Object.entries(values).filter(([ , value ]) => value !== undefined).map(([ name, value ]) => ` ${ name }="${ escapeXml(String(value)) }"`).join('');
}
