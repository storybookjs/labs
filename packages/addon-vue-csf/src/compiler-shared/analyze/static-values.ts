import type { Expression, Node, ObjectExpression } from '@babel/types';

/**
 * Strip TypeScript wrappers (`as`, `satisfies`, `!`) and parentheses from an expression.
 *
 * @example
 * ```ts
 * (value as Meta)!; // returns the `value` node
 * ```
 */
export function unwrapTs(node: Expression): Expression {
  let current = node;
  while (
    current.type === 'TSAsExpression' ||
    current.type === 'TSSatisfiesExpression' ||
    current.type === 'TSNonNullExpression' ||
    current.type === 'ParenthesizedExpression'
  ) {
    current = current.expression;
  }
  return current;
}

/** Key of an object property when it is an identifier or a string literal. */
export function propertyKey(property: ObjectExpression['properties'][number]): string | undefined {
  if (property.type === 'SpreadElement' || property.computed) return undefined;
  if (property.key.type === 'Identifier') return property.key.name;
  if (property.key.type === 'StringLiteral') return property.key.value;
  return undefined;
}

export function staticString(node: Node): string | undefined {
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

export function staticStringArray(node: Node): string[] | undefined {
  if (node.type !== 'ArrayExpression') return undefined;
  const values: string[] = [];
  for (const element of node.elements) {
    const value = element ? staticString(element) : undefined;
    if (value === undefined) return undefined;
    values.push(value);
  }
  return values;
}
