/**
 * Every word becomes a prefix match, quoted so user input can never form FTS syntax. Punctuation
 * splits a word the same way the index does, so "K-Electric" and "1,860" find what was printed.
 */
export function ftsQuery(search: string): string | null {
  const words = search
    .split(/\s+/)
    .map((w) => w.replace(/[^0-9A-Za-z\u00C0-\uFFFF]+|[\u00D7\u00F7\u2000-\u206F\u3000-\u303F]+/g, ' ').trim())
    .filter(Boolean);
  return words.length ? words.map((w) => `"${w}"*`).join(' ') : null;
}
