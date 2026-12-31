import { basename } from 'pathe';
import { storyNameFromExport } from 'storybook/internal/csf';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { resolveStories } from '../../../compiler-shared/analyze/resolve.ts';
import { orderByParents } from '../../../compiler-shared/analyze/stories.ts';
import { toImportPath } from '../../../shared/import-path.ts';
import { ID, metaKey, RUNTIME_ID } from '../../shared/generated-code.ts';

export interface StoryExportsOptions {
  /** Path of the stories file. */
  filename: string;
  /** Root of the project, which the meta key of the file is relative to. */
  root: string;
  /** Working directory of Storybook, which the import path of the file is relative to. */
  cwd: string;
  /** Result of `analyzeVueCsf()` for the stories file. */
  analysis: VueCsfAnalysis;
  /** Whether the module declares `__vueCsf_meta`; otherwise it is read with `metaOf()`. */
  metaIsHere: boolean;
}

export function runtimeImport(metaIsHere: boolean): string {
  const names = [`readStories as ${ID.readStories}`];
  if (!metaIsHere) names.push(`metaOf as ${ID.metaOf}`);
  return `import { ${names.join(', ')} } from ${JSON.stringify(RUNTIME_ID)};\n`;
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
  const { filename, root, cwd, analysis, metaIsHere } = options;
  const { stories } = analysis;
  const file = basename(filename);

  const lines: string[] = [''];
  if (!metaIsHere) {
    // The Vue plugin compiled the script into its own module: the meta comes from the runtime.
    lines.push(
      `const ${ID.meta} = ${ID.metaOf}(${JSON.stringify(metaKey(filename, root))}, ${JSON.stringify(file)});`
    );
  }

  const resolved = resolveStories(analysis);
  // What the build knows statically about each story, passed to the runtime.
  const info = { filename: file, importPath: toImportPath(filename, cwd), stories: resolved };
  lines.push(`const ${ID.info} = ${JSON.stringify(info)};`);

  lines.push(
    `const ${ID.stories} = await ${ID.readStories}(${ID.component}, ${ID.info}, ${ID.meta});`
  );

  // A story is exported under a local name: `export const Error` would shadow the global for the
  // whole module, also for the code Vue generates.
  const localOf = new Map(stories.map((story, index) => [story.exportName, `${ID.story}${index}`]));
  const parentOf = new Map(resolved.map((story) => [story.exportName, story.chain[1]]));
  for (const story of orderByParents(stories)) {
    const parent = parentOf.get(story.exportName);
    const receiver = parent ? `${localOf.get(parent)}.extend` : `${ID.meta}.story`;
    const properties = [
      `...${ID.stories}[${JSON.stringify(story.exportName)}]`,
      // Always set: `.extend()` would otherwise inherit the parent's name.
      `name: ${JSON.stringify(story.name ?? storyNameFromExport(story.exportName))}`,
      `tags: ${JSON.stringify(story.tags)}`,
    ];
    lines.push(
      `const ${localOf.get(story.exportName)} = ${receiver}({ ${properties.join(', ')} });`
    );
  }
  const specifiers = stories.map(
    (story) => `${localOf.get(story.exportName)} as ${story.exportName}`
  );
  lines.push(
    `export { ${specifiers.join(', ')} };`,
    `export const __namedExportsOrder = ${JSON.stringify(stories.map((story) => story.exportName))};`,
    ''
  );
  return lines.join('\n');
}
