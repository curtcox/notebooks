/** The Markdown headings in a text, in order. */
export function headings(source) {
  return Array.from(source.matchAll(/^(#{1,6})[ \t]+(.+)$/gm), ([, marks, text]) => ({
    level: marks.length,
    text: text.trim(),
  }));
}
