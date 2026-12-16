import {
  type DirectiveNode,
  type ElementNode,
  NodeTypes,
  type TemplateChildNode,
} from '@vue/compiler-dom';
import { parse as parseSfc } from 'vue/compiler-sfc';

import type { VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';
import type { VueCsfStory } from '../../compiler-shared/analyze/stories.ts';
import {
  resolvesTo,
  simpleExpression,
  slotDirective,
} from '../../compiler-shared/analyze/template.ts';
import { commentText, sliceBlock } from './text.ts';

/** Comments that are directives for tools, not descriptions. */
const TOOL_DIRECTIVE =
  /^\s*(?:eslint-|eslint\s|prettier-ignore|@ts-|@vue-|v8 ignore|c8 ignore|istanbul ignore)/;

export interface SlotSource {
  /** The slot's content, as written. */
  content: string;
  /** The slot's props pattern (`{ args }`), as written. */
  param?: string;
  nodes: TemplateChildNode[];
}

/** A `<Story>` as written in the template. */
export interface StoryMarkup {
  story: VueCsfStory;
  /** The HTML comment above it, as a description. */
  comment?: string;
  /** The expression of its `:args`. */
  args?: string;
  slots: Map<string, SlotSource>;
  /** The children of the `<Story>` other than its `#template`, as written. */
  inner?: string;
  innerNodes: TemplateChildNode[];
  /** The slot directive written on the `<Story>` itself (`v-slot="{ n }"`, `#footer`). */
  ownSlot?: { name: string; param?: string };
}

function slotNameAndParam(slot: DirectiveNode): { name: string; param: string | undefined } {
  return {
    name: simpleExpression(slot.arg)?.content ?? 'default',
    param: simpleExpression(slot.exp)?.content,
  };
}

function isSlotTemplate(node: TemplateChildNode, name?: string): node is ElementNode {
  if (node.type !== NodeTypes.ELEMENT || node.tag !== 'template') return false;
  const slot = slotDirective(node);
  return !!slot && (name === undefined || slotNameAndParam(slot).name === name);
}

/** The slots written on a component node: `<template #name>` children and the rest as default. */
function slotsOf(node: ElementNode, source: string): Map<string, SlotSource> {
  const slots = new Map<string, SlotSource>();
  const sliceOf = (nodes: TemplateChildNode[]) =>
    nodes.length
      ? sliceBlock(source, nodes[0]!.loc.start.offset, nodes.at(-1)!.loc.end.offset)
      : '';
  const own = slotDirective(node);
  const defaults: TemplateChildNode[] = [];
  for (const child of node.children) {
    if (isSlotTemplate(child)) {
      const { name, param } = slotNameAndParam(slotDirective(child)!);
      slots.set(name, { content: sliceOf(child.children), param, nodes: child.children });
    } else if (child.type !== NodeTypes.COMMENT || defaults.length > 0) {
      defaults.push(child);
    }
  }
  const meaningful = defaults.some(
    (child) =>
      !(child.type === NodeTypes.TEXT && !child.content.trim()) && child.type !== NodeTypes.COMMENT
  );
  if (meaningful) {
    const { name, param } = own ? slotNameAndParam(own) : { name: 'default', param: undefined };
    slots.set(name, { content: sliceOf(defaults), param, nodes: defaults });
  }
  return slots;
}

/** The `<Story>` tags of a stories file by export name, and the content of its `<Template>`. */
export function readStoryMarkups(
  source: string,
  filename: string,
  analysis: VueCsfAnalysis
): { markups: Map<string, StoryMarkup>; template?: SlotSource } {
  // Comments are kept (in production the compiler drops them by default): they describe stories.
  const { descriptor } = parseSfc(source, { filename, templateParseOptions: { comments: true } });
  const { meta } = analysis;
  const markups = new Map<string, StoryMarkup>();
  let template: SlotSource | undefined;
  let comment: string | undefined;
  let index = 0;
  for (const node of descriptor.template!.ast!.children) {
    if (node.type === NodeTypes.COMMENT) {
      // A directive for a tool (`eslint-disable-next-line`) neither describes nor ends a story.
      if (!TOOL_DIRECTIVE.test(node.content)) comment = commentText(node.content);
      continue;
    }
    if (node.type !== NodeTypes.ELEMENT) continue;
    if (resolvesTo(node, meta.templateLocal)) {
      template = slotsOf(node, source).get('default');
    } else if (resolvesTo(node, meta.storyLocal)) {
      const story = analysis.stories[index++]!;
      const args = simpleExpression(
        node.props.find(
          (prop): prop is DirectiveNode =>
            prop.type === NodeTypes.DIRECTIVE &&
            prop.name === 'bind' &&
            simpleExpression(prop.arg)?.content === 'args'
        )?.exp
      )?.content;
      const own = slotDirective(node);
      const innerNodes = node.children.filter((child) => !isSlotTemplate(child, 'template'));
      markups.set(story.exportName, {
        story,
        comment,
        args,
        slots: slotsOf(node, source),
        inner: innerNodes.some((child) => child.type !== NodeTypes.TEXT || child.content.trim())
          ? sliceBlock(source, innerNodes[0]!.loc.start.offset, innerNodes.at(-1)!.loc.end.offset)
          : undefined,
        innerNodes,
        ...(own && { ownSlot: slotNameAndParam(own) }),
      });
    }
    comment = undefined;
  }
  return { markups, template };
}
