import type { Expression, Statement } from '@babel/types';
import {
  advancePositionWithClone,
  ElementTypes,
  NodeTypes,
  type DirectiveNode,
  type ElementNode,
  type ExpressionNode,
  type RootNode,
  type SimpleExpressionNode,
  type SourceLocation,
  type TemplateChildNode,
} from '@vue/compiler-dom';
import { camelize, capitalize } from 'vue';
import { babelParse } from 'vue/compiler-sfc';

import { storyNameToExportName } from '../../shared/export-name.ts';
import { babelSyntaxError, VueCsfError, vuePosition } from '../errors.ts';
import type { VueCsfMeta } from './script.ts';
import { staticString, staticStringArray, unwrapTs } from './static-values.ts';
import type { VueCsfStory } from './stories.ts';

/** Narrow a directive argument or expression to a simple expression. */
export function simpleExpression(
  node: ExpressionNode | undefined
): SimpleExpressionNode | undefined {
  return node?.type === NodeTypes.SIMPLE_EXPRESSION ? node : undefined;
}

/** `v-slot` (`#name`) directive of an element. */
export function slotDirective(node: ElementNode): DirectiveNode | undefined {
  return node.props.find(
    (prop): prop is DirectiveNode => prop.type === NodeTypes.DIRECTIVE && prop.name === 'slot'
  );
}

/** Parse an attribute expression that starts at `start` in the stories file. */
function parseTemplateExpression(
  content: string,
  start: SourceLocation['start'],
  filename: string
): Expression {
  let statement: Statement;
  try {
    statement = babelParse(`(${content})`, {
      plugins: ['typescript'],
      startLine: start.line,
      // Babel columns are 0-based, and the expression is wrapped in parentheses.
      startColumn: Math.max(0, start.column - 2),
    }).program.body[0]!;
  } catch (cause) {
    throw babelSyntaxError(
      filename,
      cause,
      (reason) => `\`${content}\` is not an expression: ${reason}`
    );
  }
  return unwrapTs((statement as Statement & { expression: Expression }).expression);
}

function hyphenate(value: string): string {
  return value.replace(/\B([A-Z])/g, '-$1').toLowerCase();
}

/**
 * Whether a component tag resolves to a `<script setup>` binding, like Vue's compiler does.
 *
 * @example
 * ```html
 * <!-- All resolve to the `MyStory` binding. -->
 * <my-story /> <myStory /> <MyStory />
 * ```
 */
export function resolvesTo(node: ElementNode, binding: string | undefined): boolean {
  if (!binding || node.tagType !== ElementTypes.COMPONENT) return false;
  const camel = camelize(node.tag);
  return node.tag === binding || camel === binding || capitalize(camel) === binding;
}

/**
 * Read the `<Story>` and `<Template>` tags of the template.
 *
 * @throws {VueCsfError} When the template breaks a rule of the format.
 */
export function readTemplate(
  root: RootNode,
  meta: VueCsfMeta,
  scriptBindings: ReadonlySet<string>,
  filename: string
): { stories: VueCsfStory[]; hasTemplate: boolean } {
  const stories: VueCsfStory[] = [];
  let templates = 0;
  const allowedAtRoot = `<${meta.storyLocal}>${meta.templateLocal ? `, <${meta.templateLocal}>` : ''} and comments`;

  const visit = (node: TemplateChildNode, depth: number) => {
    const loc = vuePosition(node.loc.start);
    if (node.type === NodeTypes.ELEMENT) {
      const isStory = resolvesTo(node, meta.storyLocal);
      const isTemplate = resolvesTo(node, meta.templateLocal);
      if (isStory || isTemplate) {
        // Vue tries the tag as written, then in camelCase, before PascalCase.
        const local = isStory ? meta.storyLocal : meta.templateLocal!;
        const other = [node.tag, camelize(node.tag)].find(
          (name) => name !== local && scriptBindings.has(name)
        );
        if (other) {
          throw new VueCsfError(
            filename,
            `<${node.tag}> is not <${local}>: Vue resolves it to \`${other}\`, which the script also imports or declares. Write <${local}>, or rename \`${other}\`.`,
            { loc }
          );
        }
      }
      if ((isStory || isTemplate) && depth > 0) {
        throw new VueCsfError(
          filename,
          `<${node.tag}> must be a direct child of the root <template>, not nested in another element`,
          { loc }
        );
      }
      if (!isStory && !isTemplate && depth === 0) {
        throw new VueCsfError(
          filename,
          `<${node.tag}> is at the root of the template, where only ${allowedAtRoot} are allowed: it would render in every story. Move it into a story.`,
          { loc }
        );
      }
      if (isStory || isTemplate) {
        const conditional = node.props.find(
          (prop) =>
            prop.type === NodeTypes.DIRECTIVE &&
            ['if', 'else-if', 'else', 'for', 'show'].includes(prop.name)
        );
        if (conditional) {
          throw new VueCsfError(filename, `v-${conditional.name} is not allowed on <${node.tag}>`, {
            loc: vuePosition(conditional.loc.start),
          });
        }
      }
      if (isStory) stories.push(readStory(node, filename));
      if (isTemplate && ++templates > 1) {
        throw new VueCsfError(filename, `only one <${node.tag}> is allowed per file`, { loc });
      }
      for (const child of node.children) visit(child, depth + 1);
    } else if (depth === 0 && node.type !== NodeTypes.COMMENT) {
      const isBlank = node.type === NodeTypes.TEXT && !node.content.trim();
      if (!isBlank) {
        const { start, source } = node.loc;
        throw new VueCsfError(
          filename,
          `the root of the template can only hold ${allowedAtRoot}: other content would render in every story`,
          // A text node starts with the whitespace after the previous tag.
          {
            loc: vuePosition(
              advancePositionWithClone(start, source, Math.max(0, source.search(/\S/)))
            ),
          }
        );
      }
    }
  };
  for (const child of root.children) visit(child, 0);
  return { stories, hasTemplate: templates > 0 };
}

type Attribute = { loc: SourceLocation } & (
  | { value: string | true }
  | { expression: string; start: SourceLocation['start'] }
);

function readStory(node: ElementNode, filename: string): VueCsfStory {
  const attributes = new Map<string, Attribute>();
  const setAttribute = (key: string, attribute: Attribute) => {
    // Two spellings of one prop: Vue keeps the first (same name) or the last (kebab and camel).
    if (attributes.has(key)) {
      throw new VueCsfError(filename, `a <${node.tag}> sets \`${hyphenate(key)}\` twice`, {
        loc: vuePosition(attribute.loc.start),
      });
    }
    attributes.set(key, attribute);
  };
  for (const prop of node.props) {
    if (prop.type === NodeTypes.ATTRIBUTE) {
      setAttribute(camelize(prop.name), { loc: prop.loc, value: prop.value?.content ?? true });
    } else if (prop.name === 'bind') {
      const arg = simpleExpression(prop.arg);
      if (!arg || !arg.isStatic) {
        throw new VueCsfError(
          filename,
          `\`v-bind\` ${prop.arg ? 'with a dynamic argument ' : 'without an argument '}is not allowed on <${node.tag}>: tools read \`name\`, \`export-name\`, \`extend\`, \`tags\` and \`as-child\` without running the file. Bind each prop on its own.`,
          { loc: vuePosition(prop.loc.start) }
        );
      }
      // `:tags` alone is short for `:tags="tags"`.
      const key = camelize(arg.content);
      const exp = simpleExpression(prop.exp);
      setAttribute(key, {
        loc: prop.loc,
        expression: exp?.content ?? key,
        start: (exp ?? arg).loc.start,
      });
    } else if (prop.name === 'model') {
      throw new VueCsfError(
        filename,
        `\`v-model\` is not allowed on <${node.tag}>: its props are read without running the file`,
        { loc: vuePosition(prop.loc.start) }
      );
    }
  }

  const parseExpression = (attribute: { expression: string; start: SourceLocation['start'] }) =>
    parseTemplateExpression(attribute.expression, attribute.start, filename);
  const readString = (key: string): string | undefined => {
    const attribute = attributes.get(key);
    if (!attribute) return undefined;
    if ('value' in attribute) {
      if (attribute.value === true) {
        throw new VueCsfError(filename, `the \`${hyphenate(key)}\` of a <Story> needs a value`, {
          loc: vuePosition(attribute.loc.start),
        });
      }
      return attribute.value;
    }
    const value = staticString(parseExpression(attribute));
    if (value === undefined) {
      throw new VueCsfError(
        filename,
        `the \`${hyphenate(key)}\` of a <Story> must be static (got \`${attribute.expression}\`)`,
        { loc: vuePosition(attribute.loc.start) }
      );
    }
    return value;
  };

  const name = readString('name');
  if (name !== undefined && !name.trim()) {
    throw new VueCsfError(filename, 'the `name` of a <Story> cannot be blank', {
      loc: vuePosition(attributes.get('name')!.loc.start),
    });
  }
  const exportName = readString('exportName') ?? (name ? storyNameToExportName(name) : undefined);
  if (!exportName) {
    throw new VueCsfError(filename, 'every <Story> needs a `name` or an `export-name`', {
      loc: vuePosition(node.loc.start),
    });
  }

  let tags: string[] = [];
  const tagsAttribute = attributes.get('tags');
  if (tagsAttribute) {
    const value =
      'expression' in tagsAttribute ? staticStringArray(parseExpression(tagsAttribute)) : undefined;
    if (!value) {
      throw new VueCsfError(
        filename,
        `the \`tags\` of <Story> "${exportName}" must be an array of string literals, e.g. :tags="['autodocs']"`,
        { loc: vuePosition(tagsAttribute.loc.start) }
      );
    }
    tags = value;
  }

  let asChild: boolean | undefined;
  const asChildAttribute = attributes.get('asChild');
  if (asChildAttribute) {
    if ('value' in asChildAttribute) {
      // Any text is a string for Vue, so `as-child="false"` would be true.
      if (asChildAttribute.value !== true && asChildAttribute.value !== '') {
        throw new VueCsfError(
          filename,
          `the \`as-child\` of <Story> "${exportName}" cannot have a text value: write \`as-child\` or \`:as-child="false"\``,
          { loc: vuePosition(asChildAttribute.loc.start) }
        );
      }
      asChild = true;
    } else {
      const value = parseExpression(asChildAttribute);
      if (value.type !== 'BooleanLiteral') {
        throw new VueCsfError(
          filename,
          `the \`as-child\` of <Story> "${exportName}" must be static`,
          { loc: vuePosition(asChildAttribute.loc.start) }
        );
      }
      asChild = value.value;
    }
  }

  const slotOf = (element: ElementNode): string | undefined => {
    const slot = slotDirective(element);
    if (!slot) return undefined;
    const arg = simpleExpression(slot.arg);
    if (arg && !arg.isStatic) {
      throw new VueCsfError(
        filename,
        `a dynamic slot name (\`#[${arg.content}]\`) is not allowed in <Story> "${exportName}": its slots are read without running the file`,
        { loc: vuePosition(slot.loc.start) }
      );
    }
    return arg?.content ?? 'default';
  };

  const slots = new Set<string>();
  const ownSlot = slotOf(node);
  // Vue makes no slot of comments and blank text alone.
  const children = node.children.filter(
    (child) =>
      child.type !== NodeTypes.COMMENT && !(child.type === NodeTypes.TEXT && !child.content.trim())
  );
  if (ownSlot) {
    // With a slot on the tag, every child belongs to that slot.
    if (children.length > 0) slots.add(ownSlot);
  } else {
    for (const child of children) {
      const slot =
        child.type === NodeTypes.ELEMENT && child.tag === 'template' ? slotOf(child) : undefined;
      slots.add(slot ?? 'default');
    }
  }

  return {
    name,
    exportName,
    extend: readString('extend'),
    tags,
    asChild,
    slots: [...slots],
  };
}
