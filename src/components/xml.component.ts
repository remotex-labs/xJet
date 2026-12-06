/**
 * Escapes text for an XML attribute or element, dropping the characters that XML forbids.
 *
 * @param text - The text
 * @returns The escaped text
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
 * @since 2.0.0
 */

export function xmlAttributes(values: Record<string, string | number | undefined>): string {
    return Object.entries(values).filter(([ , value ]) => value !== undefined).map(([ name, value ]) => ` ${ name }="${ escapeXml(String(value)) }"`).join('');
}
