/** Returns `value` as a JS string literal in `quote`, or JSON-escaped when needed. */
export function quoteString(value: string, quote: "'" | '"'): string {
  return /['"\\\n\r\u2028\u2029]/.test(value) ? JSON.stringify(value) : `${quote}${value}${quote}`;
}

/** Returns an HTML attribute value: double-quoted, or single-quoted when it contains `"`. */
export function quoteAttribute(value: string): string {
  return value.includes('"') ? `'${value}'` : `"${value}"`;
}

const indentOf = (line: string) => line.match(/^[ \t]*/)![0].length;

/** Turns an HTML comment into a description, removing leading `*` and common indentation. */
export function commentText(text: string): string {
  const lines = text.split('\n').map((line) => line.replace(/^\s*\*(?: |$)/, ''));
  const indents = lines
    .slice(1)
    .filter((line) => line.trim())
    .map(indentOf);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines
    .map((line, index) => (index === 0 ? line : line.slice(common)))
    .join('\n')
    .trim();
}

/**
 * Returns `source` from `start` to `end`, dedented. The whitespace before `start` on its line counts as indentation.
 */
export function sliceBlock(source: string, start: number, end: number): string {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  const leading = source.slice(lineStart, start);
  const text = (/^\s*$/.test(leading) ? leading : '') + source.slice(start, end);
  const lines = text.split('\n');
  const indents = lines.filter((line) => line.trim()).map(indentOf);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines
    .map((line) => line.slice(Math.min(common, indentOf(line))))
    .join('\n')
    .trim();
}

export function indentBlock(text: string): string {
  return text
    .split('\n')
    .map((line) => (line ? `  ${line}` : line))
    .join('\n');
}

/**
 * Escapes the ends of block comments in `text` with one more backslash before their slash, so {@link unescapeComment} gives `text` back.
 */
export function escapeComment(text: string): string {
  return text.replace(/\*(\\*)\//g, '*$1\\/');
}

/** Reverts {@link escapeComment}. */
export function unescapeComment(text: string): string {
  return text.replace(/\*(\\*)\\\//g, '*$1/');
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
