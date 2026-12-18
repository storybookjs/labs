import { basename } from 'pathe';
import { storyNameFromExport } from 'storybook/internal/csf';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { orderByParents, resolveExtend } from '../../../compiler-shared/analyze/stories.ts';
import { ID, metaKey } from '../../shared/generated-code.ts';

export interface StoryExportsOptions {
  /** Path of the stories file. */
  filename: string;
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
 * export const Primary = __vueCsf_meta.story({ ...__vueCsf_stories['Primary'], name, tags });
 * export const Large = Primary.extend({ ...__vueCsf_stories['Large'], name, tags });
 * export const __namedExportsOrder = ['Primary', 'Large'];
 * ```
 */
export function storyExports(options: StoryExportsOptions): string {
  const { filename, analysis, metaIsHere } = options;
  const { stories } = analysis;
  const file = basename(filename);

  const lines: string[] = [''];
  if (!metaIsHere) {
    // The Vue plugin compiled the script into its own module: the meta comes from the runtime.
    lines.push(
      `const ${ID.meta} = ${ID.metaOf}(${JSON.stringify(metaKey(filename))}, ${JSON.stringify(file)});`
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

  for (const story of orderByParents(stories)) {
    const parent = parentOf.get(story);
    const receiver = parent ? `${parent.exportName}.extend` : `${ID.meta}.story`;
    const properties = [
      `...${ID.stories}[${JSON.stringify(story.exportName)}]`,
      // Always set: `.extend()` would otherwise inherit the parent's name.
      `name: ${JSON.stringify(story.name ?? storyNameFromExport(story.exportName))}`,
      `tags: ${JSON.stringify(story.tags)}`,
    ];
    lines.push(`export const ${story.exportName} = ${receiver}({ ${properties.join(', ')} });`);
  }
  lines.push(
    `export const __namedExportsOrder = ${JSON.stringify(stories.map((story) => story.exportName))};`,
    ''
  );
  return lines.join('\n');
}
