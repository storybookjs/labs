import type { TemplateChildNode } from '@vue/compiler-dom';
import { storyNameFromExport } from 'storybook/internal/csf';
import { camelize, capitalize } from 'vue';

import type { VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';
import type { VueCsfStory } from '../../compiler-shared/analyze/stories.ts';
import type { StaticStory } from '../../shared/static-story.ts';
import { mergeArgs } from './args.ts';
import type { ScriptImports } from './imports.ts';
import type { SlotSource, StoryMarkup } from './story-markup.ts';
import { templateReferences } from './template-references.ts';
import { escapeComment, indentBlock, quoteAttribute } from './text.ts';

/** A story of the generated CSF code, as docs need it. */
export interface CsfSourceStory {
  exportName: string;
  /** Display name. */
  name: string;
  /** The addon's own snippet, only for `as-child` stories, which the renderer cannot build. */
  snippet?: string;
  /** What the snippet cannot reproduce, one sentence each. */
  warnings: string[];
  /** Set when the story renders nothing on the canvas, which no snippet shows. */
  rendersNothing?: true;
}

/** Vue built-in components, used without imports. */
const BUILT_IN_COMPONENTS = new Set([
  'Transition',
  'TransitionGroup',
  'KeepAlive',
  'Teleport',
  'Suspense',
  'BaseTransition',
  'Component',
]);

/** The stories file context of {@link storySource}. */
export interface StorySourceContext {
  analysis: VueCsfAnalysis;
  /** `<Story>` tags by export name. */
  markups: Map<string, StoryMarkup>;
  /** Content of the file's `<Template>`. */
  template?: SlotSource;
  imports: ScriptImports;
}

/** The template a story renders. */
interface Render {
  template: string;
  /** AST nodes of the template, to find its references. */
  nodes: TemplateChildNode[];
  /** Props pattern of the source slot (`{ args }`). */
  param?: string;
  /** Props pattern around the nodes (`v-slot="{ n }"` on the `<Story>`). */
  scope?: string;
}

/** Returns the template a story renders, as the canvas does for its kind of render. */
function renderOf(
  content: StoryMarkup,
  resolved: StaticStory,
  context: StorySourceContext,
  warnings: string[]
): Render | undefined {
  const componentLocal = context.analysis.meta.component?.local;
  // Empty without a `<Template>` or with an empty one: the canvas renders nothing then.
  const fileTemplate = (): Render =>
    context.template
      ? { ...context.template, template: context.template.content }
      : { template: '', nodes: [] };
  switch (resolved.render) {
    case 'template': {
      const ownTemplate = content.slots.get('template')!;
      return { ...ownTemplate, template: ownTemplate.content };
    }
    case 'asChild':
      return { template: content.slots.get('default')?.content ?? '', nodes: content.innerNodes };
    case 'slots': {
      const { ownSlot } = content;
      if (!componentLocal) {
        warnings.push('The meta has no imported `component` to forward the slots to.');
        // Like the canvas: the default slot alone, or else the file's `<Template>`.
        const defaultSlot = content.slots.get('default');
        if (resolved.slots.includes('default')) {
          return {
            template: defaultSlot?.content ?? '',
            nodes: defaultSlot?.nodes ?? [],
            scope: ownSlot?.param,
          };
        }
        return fileTemplate();
      }
      // Wrap the content in the slot the `<Story>` names, with its props (`v-slot="{ n }"`).
      const inner = content.inner ?? '';
      const body =
        ownSlot && (ownSlot.param !== undefined || ownSlot.name !== 'default')
          ? `<template #${ownSlot.name}${ownSlot.param === undefined ? '' : `=${quoteAttribute(ownSlot.param)}`}>\n${indentBlock(inner)}\n</template>`
          : inner;
      return {
        template: `<${componentLocal} v-bind="args">\n${indentBlock(body)}\n</${componentLocal}>`,
        nodes: content.innerNodes,
        scope: ownSlot?.param,
      };
    }
    case 'fileTemplate':
      return fileTemplate();
    case 'component':
      return undefined;
  }
}

/**
 * Generates the CSF export of a story. Args merge along the `extend` chain; the template follows the story's kind of render.
 *
 * @example
 * ```vue
 * <Story name="Primary" :args="{ primary: true }">Click me</Story>
 * ```
 * becomes
 * ```ts
 * export const Primary = {
 *   name: "Primary",
 *   args: { primary: true, "default": undefined },
 *   render: (args) => ({
 *     components: { Button },
 *     setup() {
 *       return { args };
 *     },
 *     template: "<Button v-bind=\"args\">\n  Click me\n</Button>",
 *   }),
 * };
 * ```
 */
export function storySource(
  story: VueCsfStory,
  resolved: StaticStory,
  context: StorySourceContext
): { lines: string[]; info: CsfSourceStory } {
  const { analysis, markups, imports } = context;
  const markup = markups.get(story.exportName)!;
  const chain = resolved.chain.map((exportName) => markups.get(exportName)!);
  const warnings: string[] = [];
  const content = markups.get(resolved.content)!;
  // A slot written on the `<Story>` overrides the slot arg of the same name: unset that arg.
  const forwardedSlots = resolved.slots.map((slot) => `${JSON.stringify(slot)}: undefined`);
  const args = mergeArgs([
    ...chain.map((link) => link.args).reverse(),
    ...(forwardedSlots.length ? [`{ ${forwardedSlots.join(', ')} }`] : []),
  ]);

  const componentLocal = analysis.meta.component?.local;
  const isImported = (name: string) => imports.byLocal.has(name);
  // Names the scripts declare themselves, which the snippet does not declare.
  const isScriptLocal = (name: string) =>
    analysis.bindings.has(name) &&
    !isImported(name) &&
    name !== analysis.meta.storyLocal &&
    name !== analysis.meta.templateLocal;

  let renderSource: string[] = [];
  let snippet: string | undefined;
  const render = renderOf(content, resolved, context, warnings);
  const rendersNothing = render !== undefined && !render.template.trim();
  if (render) {
    if (
      render.param !== undefined &&
      !/^\{\s*args\s*(,\s*context\s*)?\}$/.test(render.param.trim())
    ) {
      warnings.push(
        `The template's props are named \`${render.param.trim()}\`; the snippet reads only \`{ args }\`.`
      );
    }
    // The snippet only provides `args` among the slot props.
    const used = templateReferences(
      render.nodes,
      render.param === undefined ? render.scope : '{ args }'
    );
    const components = new Set<string>(
      render.template.startsWith(`<${componentLocal} v-bind="args">`) && componentLocal
        ? [componentLocal]
        : []
    );
    /** Imported values and `<NS.Thing>` namespaces the template uses. */
    const values = new Set<string>();
    const notImported: string[] = [];
    /** Components the scripts declare. */
    const localComponents = new Set<string>();
    for (const tag of used.componentTags) {
      if (BUILT_IN_COMPONENTS.has(capitalize(camelize(tag)))) continue;
      const namespace = tag.includes('.') ? tag.slice(0, tag.indexOf('.')) : undefined;
      const names = namespace ? [namespace] : [tag, camelize(tag), capitalize(camelize(tag))];
      const imported = names.find(isImported);
      const local = names.find(isScriptLocal);
      if (imported) (namespace ? values : components).add(imported);
      else if (local) localComponents.add(local);
      else notImported.push(`<${tag}>`);
    }
    for (const name of used.identifiers) {
      if (isImported(name) && !components.has(name)) values.add(name);
    }
    const locals = [
      ...localComponents,
      ...[...used.identifiers].filter(
        (name) =>
          !localComponents.has(name) &&
          (isScriptLocal(name) || (name === 'context' && render.param !== undefined))
      ),
    ];
    if (locals.length > 0) {
      warnings.push(
        `The snippet uses ${locals.map((name) => `\`${name}\``).join(', ')} from the stories file, which it does not declare.`
      );
    }
    if (notImported.length > 0) {
      warnings.push(
        `${notImported.join(', ')} ${notImported.length === 1 ? 'is' : 'are'} not imported in the stories file.`
      );
    }
    if (resolved.render === 'asChild' && !rendersNothing) {
      const statements = [...components, ...values]
        .map((local) => imports.byLocal.get(local)!)
        .sort();
      const markupBlock = `<template>\n${indentBlock(render.template.trim())}\n</template>`;
      snippet = statements.length
        ? `<script lang="ts" setup>\n${statements.join('\n')}\n</script>\n\n${markupBlock}`
        : markupBlock;
    }
    renderSource = [
      '  render: (args) => ({',
      `    components: { ${[...components].join(', ')} },`,
      '    setup() {',
      `      return { ${['args', ...values].join(', ')} };`,
      '    },',
      `    template: ${JSON.stringify(render.template.trim())},`,
      '  }),',
    ];
  }

  const name = story.name ?? storyNameFromExport(story.exportName);
  return {
    lines: [
      ...(markup.comment ? [`/** ${escapeComment(markup.comment)} */`] : []),
      `export const ${story.exportName} = {`,
      `  name: ${JSON.stringify(name)},`,
      `  args: ${args},`,
      ...renderSource,
      '};',
    ],
    info: {
      exportName: story.exportName,
      name,
      warnings,
      ...(snippet !== undefined && { snippet }),
      ...(rendersNothing && { rendersNothing }),
    },
  };
}
