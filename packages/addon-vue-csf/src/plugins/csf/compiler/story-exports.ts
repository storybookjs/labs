import { basename } from 'pathe';
import { storyNameFromExport } from 'storybook/internal/csf';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { orderByParents, resolveExtend } from '../../../compiler-shared/analyze/stories.ts';
import { ID, metaKey } from '../../shared/generated-code.ts';

export interface StoryExportsOptions {
  /** Path of the stories file. */
  filename: string;
  /** Root of the project, which the meta key of the file is relative to. */
  root: string;
  /** Result of `analyzeVueCsf()` for the stories file. */
  analysis: VueCsfAnalysis;
  /** Whether the module declares `__vueCsf_meta`; otherwise it is read with `metaOf()`. */
  metaIsHere: boolean;
}

export function runtimeImport(runtimeId: string, metaIsHere: boolean): string {
  const names = [`readStories as ${ID.readStories}`];
  if (!metaIsHere) names.push(`metaOf as ${ID.metaOf}`);
  return `import { ${names.join(', ')} } from ${JSON.stringify(runtimeId)};\n`;
}

/**
 * Generates one export per `<Story>`. `name` and `tags` are inlined for Storybook's static CSF parser; the rest comes from `readStories()`.
 *
 * @example
 * ```js
 * const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, …);
 * const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories['Primary'], name, tags });
 * const __vueCsf_story1 = __vueCsf_story0.extend({ ...__vueCsf_stories['Large'], name, tags });
 * export { __vueCsf_story0 as Primary, __vueCsf_story1 as Large };
 * export const __namedExportsOrder = ['Primary', 'Large'];
 * ```
 */
export function storyExports(options: StoryExportsOptions): string {
  const { filename, root, analysis, metaIsHere } = options;
  const { stories } = analysis;
  const file = basename(filename);

  const lines: string[] = [''];
  if (!metaIsHere) {
    // The Vue plugin compiled the script into its own module: the meta comes from the runtime.
    lines.push(
      `const ${ID.meta} = ${ID.metaOf}(${JSON.stringify(metaKey(filename, root))}, ${JSON.stringify(file)});`
    );
  }

  const parentOf = new Map(
    stories.map((story) => [
      story,
      story.extend === undefined ? undefined : resolveExtend(story.extend, stories),
    ])
  );

  // What the build knows statically about each story, passed to the runtime.
  const staticStories = stories.map((story) => ({
    exportName: story.exportName,
    ...(story.name !== undefined && { name: story.name }),
    ...(parentOf.get(story) && { extend: parentOf.get(story)!.exportName }),
    ...(story.asChild !== undefined && { asChild: story.asChild }),
    slots: story.slots,
  }));
  lines.push(
    `const ${ID.info} = ${JSON.stringify({
      filename: file,
      hasTemplate: analysis.hasTemplate,
      stories: staticStories,
    })};`
  );

  lines.push(
    `const ${ID.stories} = await ${ID.readStories}(${ID.component}, ${ID.info}, ${ID.meta});`
  );

  // A story is exported under a local name: `export const Error` would shadow the global for the
  // whole module, also for the code Vue generates.
  const localOf = new Map(stories.map((story, index) => [story, `${ID.story}${index}`]));
  for (const story of orderByParents(stories)) {
    const parent = parentOf.get(story);
    const receiver = parent ? `${localOf.get(parent)}.extend` : `${ID.meta}.story`;
    const properties = [
      `...${ID.stories}[${JSON.stringify(story.exportName)}]`,
      // Always set: `.extend()` would otherwise inherit the parent's name.
      `name: ${JSON.stringify(story.name ?? storyNameFromExport(story.exportName))}`,
      `tags: ${JSON.stringify(story.tags)}`,
    ];
    lines.push(`const ${localOf.get(story)} = ${receiver}({ ${properties.join(', ')} });`);
  }
  const specifiers = stories.map((story) => `${localOf.get(story)} as ${story.exportName}`);
  lines.push(
    `export { ${specifiers.join(', ')} };`,
    `export const __namedExportsOrder = ${JSON.stringify(stories.map((story) => story.exportName))};`,
    ''
  );
  return lines.join('\n');
}
