import { basename } from 'pathe';
import { storyNameFromExport } from 'storybook/internal/csf';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { orderByParents, resolveExtend } from '../../../compiler-shared/analyze/stories.ts';
import { ID, metaKey } from '../../shared/generated-code.ts';

export interface StoryExportsOptions {
  filename: string;
  analysis: VueCsfAnalysis;
  /** Whether the compiled module declares the meta (`__vueCsf_meta`). */
  metaIsHere: boolean;
}

export function runtimeImport(runtimeId: string, metaIsHere: boolean): string {
  const names = [`readStories as ${ID.readStories}`];
  if (!metaIsHere) names.push(`metaOf as ${ID.metaOf}`);
  return `import { ${names.join(', ')} } from ${JSON.stringify(runtimeId)};\n`;
}

/**
 * The code appended to the compiled stories module: one `meta.story()` or `Parent.extend()` export
 * per `<Story>`. `name` and `tags` are inlined so core's static parser reads them; the rest comes
 * from `readStories`, which the module waits for.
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

  // What the build knows of each story, for the runtime.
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
