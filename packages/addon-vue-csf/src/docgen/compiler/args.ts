import type { Node, Statement } from '@babel/types';
import { babelParse } from 'vue/compiler-sfc';

/** Static keys are merged along the `extend` chain (root first), any other part is kept as a spread. */
export function mergeArgs(sources: (string | undefined)[]): string {
  const entries = new Map<string, string>();
  let spreads = 0;
  for (const text of sources) {
    if (text === undefined) continue;
    let expression: Node;
    try {
      expression = (
        babelParse(`(${text})`, { plugins: ['typescript'] }).program.body[0] as Statement & {
          expression: Node;
        }
      ).expression;
    } catch {
      entries.set(`...${spreads++}`, `...(${text})`);
      continue;
    }
    while (
      expression.type === 'ParenthesizedExpression' ||
      expression.type === 'TSAsExpression' ||
      expression.type === 'TSSatisfiesExpression'
    ) {
      expression = expression.expression;
    }
    if (expression.type !== 'ObjectExpression') {
      entries.set(`...${spreads++}`, `...(${text})`);
      continue;
    }
    for (const property of expression.properties) {
      const slice = `(${text})`.slice(property.start!, property.end!);
      const key =
        property.type === 'ObjectProperty' && !property.computed
          ? property.key.type === 'Identifier'
            ? property.key.name
            : property.key.type === 'StringLiteral'
              ? property.key.value
              : undefined
          : undefined;
      if (key === undefined) entries.set(`...${spreads++}`, slice);
      else {
        entries.delete(key);
        entries.set(key, slice);
      }
    }
  }
  return `{ ${[...entries.values()].join(', ')} }`;
}
