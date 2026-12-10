import type { Node } from '@babel/types';
import {
  type DirectiveNode,
  ElementTypes,
  NodeTypes,
  type TemplateChildNode,
} from '@vue/compiler-dom';
import { babelParse, extractIdentifiers, walkIdentifiers } from 'vue/compiler-sfc';
import { camelize } from 'vue';

import { simpleExpression } from '../../compiler-shared/analyze/template.ts';

function parse(code: string): Node | undefined {
  for (const text of [`(${code})`, code]) {
    try {
      return babelParse(text, { plugins: ['typescript'] });
    } catch {
      // Not an expression: tried as statements next.
    }
  }
  return undefined;
}

/** The names a `v-slot` or `v-for` pattern declares (`{ item, index = 0 }`). */
function declaredNames(pattern: string | undefined): string[] {
  const ast = pattern === undefined ? undefined : parse(`(${pattern}) => {}`);
  const arrow = ast?.type === 'File' ? ast.program.body[0] : undefined;
  if (arrow?.type !== 'ExpressionStatement') return [];
  const { expression } = arrow;
  return expression.type === 'ArrowFunctionExpression'
    ? expression.params.flatMap((param) => extractIdentifiers(param)).map(({ name }) => name)
    : [];
}

/**
 * Component tags and identifiers a piece of template uses, without what the template declares.
 * `param` is the slot pattern the nodes are the content of.
 */
export function templateReferences(
  nodes: TemplateChildNode[],
  param?: string
): {
  componentTags: Set<string>;
  identifiers: Set<string>;
} {
  const componentTags = new Set<string>();
  const identifiers = new Set<string>();
  const collect = (code: string | undefined, scope: ReadonlySet<string>) => {
    const ast = code === undefined ? undefined : parse(code);
    if (!ast) return;
    walkIdentifiers(ast, (identifier, _parent, _stack, isReference, isLocal) => {
      if (isReference && !isLocal && !scope.has(identifier.name)) identifiers.add(identifier.name);
    });
  };
  /** The scope inside a pattern: a default value of the pattern reads the scope around it. */
  const declare = (pattern: string | undefined, around: ReadonlySet<string>, into: Set<string>) => {
    collect(pattern && `(${pattern}) => {}`, around);
    declaredNames(pattern).forEach((declared) => into.add(declared));
  };
  const visit = (node: TemplateChildNode, outer: ReadonlySet<string>) => {
    if (node.type === NodeTypes.INTERPOLATION) {
      collect(simpleExpression(node.content)?.content, outer);
    }
    if (node.type !== NodeTypes.ELEMENT) return;
    if (node.tagType === ElementTypes.COMPONENT) componentTags.add(node.tag);

    const directives = node.props.filter(
      (prop): prop is DirectiveNode => prop.type === NodeTypes.DIRECTIVE
    );
    // `v-for` aliases are in scope on the element, slot props only in its content.
    const onElement = new Set(outer);
    for (const { name, forParseResult } of directives) {
      if (name !== 'for' || !forParseResult) continue;
      const { source, value, key, index } = forParseResult;
      collect(simpleExpression(source)?.content, outer);
      for (const alias of [value, key, index]) {
        declare(simpleExpression(alias)?.content, outer, onElement);
      }
    }
    const inContent = new Set(onElement);
    for (const { name, exp, arg } of directives) {
      if (name === 'for') continue;
      const argument = simpleExpression(arg);
      if (argument && !argument.isStatic) collect(argument.content, onElement);
      const expression = simpleExpression(exp)?.content;
      if (name === 'slot') {
        declare(expression, onElement, inContent);
        continue;
      }
      // `:heading` is `:heading="heading"`.
      collect(
        expression ??
          (name === 'bind' && argument?.isStatic ? camelize(argument.content) : undefined),
        onElement
      );
    }
    node.children.forEach((child) => visit(child, inContent));
  };
  const scope = new Set<string>();
  declare(param, new Set(), scope);
  nodes.forEach((node) => visit(node, scope));
  return { componentTags, identifiers };
}
