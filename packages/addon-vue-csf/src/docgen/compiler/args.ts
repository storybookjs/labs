import type { Expression } from '@babel/types';

import { parseExpression, propertyKey } from '../../compiler-shared/analyze/static-values.ts';

/**
 * Merges the `args` of an `extend` chain, root first, into one object expression. Static keys override earlier ones; anything else is kept as a spread, in order.
 *
 * @example
 * ```ts
 * mergeArgs(['{ size: "sm", label: "A" }', 'base', '{ size: "lg" }']);
 * // '{ label: "A", ...(base), size: "lg" }'
 * ```
 */
export function mergeArgs(sources: (string | undefined)[]): string {
  const entries = new Map<string, string>();
  let spreads = 0;
  for (const text of sources) {
    if (text === undefined) continue;
    let expression: Expression | undefined;
    try {
      expression = parseExpression(text);
    } catch {
      // Kept as a spread below.
    }
    if (expression?.type !== 'ObjectExpression') {
      entries.set(`...${spreads++}`, `...(${text})`);
      continue;
    }
    for (const property of expression.properties) {
      const slice = `(${text})`.slice(property.start!, property.end!);
      const key = property.type === 'ObjectProperty' ? propertyKey(property) : undefined;
      if (key === undefined) entries.set(`...${spreads++}`, slice);
      else {
        entries.delete(key);
        entries.set(key, slice);
      }
    }
  }
  return `{ ${[...entries.values()].join(', ')} }`;
}
