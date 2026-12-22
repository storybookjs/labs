import type {
  Expression,
  ExpressionStatement,
  Node,
  ObjectMember,
  SpreadElement,
} from '@babel/types';
import { babelParse } from 'vue/compiler-sfc';

/**
 * Strip TypeScript wrappers (`as`, `satisfies`, `!`) from an expression.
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
    current.type === 'TSNonNullExpression'
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * Parse text as an expression, without its TypeScript wrappers. It is parsed in parentheses, so the
 * offsets of its nodes are one past those in `text`.
 */
export function parseExpression(
  text: string,
  position?: { startLine: number; startColumn: number }
): Expression {
  const { body } = babelParse(`(${text})`, { plugins: ['typescript'], ...position }).program;
  return unwrapTs((body[0] as ExpressionStatement).expression);
}

/** Key of an object property when it is an identifier or a string literal. */
export function propertyKey(property: ObjectMember | SpreadElement): string | undefined {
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
