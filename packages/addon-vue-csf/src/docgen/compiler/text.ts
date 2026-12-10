/** A string literal for `value`, in `quote` unless `value` needs escaping. */
export function quoteString(value: string, quote: "'" | '"'): string {
  return /['"\\\n\r\u2028\u2029]/.test(value) ? JSON.stringify(value) : `${quote}${value}${quote}`;
}

/** An attribute value for `value`, in double quotes unless it has some. */
export function quoteAttribute(value: string): string {
  return value.includes('"') ? `'${value}'` : `"${value}"`;
}

const indentOf = (line: string) => line.match(/^[ \t]*/)![0].length;

/** The text of an HTML comment as a description: without JSDoc-like `*` and common indent. */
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

/** `source` from `start` to `end`, from the start of `start`'s line, without the common indent. */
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

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
