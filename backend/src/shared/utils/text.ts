/**
 * Postgres rejects the NUL character in text, so letting it through turns bad
 * input into a 500. Use it as a Zod refinement on free-text fields.
 */
export const hasNoNullCharacter = (text: string) => !text.includes('\0');
