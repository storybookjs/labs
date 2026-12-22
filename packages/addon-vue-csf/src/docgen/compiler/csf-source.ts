import { analyzeVueCsf } from '../../compiler-shared/analyze/index.ts';
import { resolveStories } from '../../compiler-shared/analyze/resolve.ts';
import { scriptImports } from './imports.ts';
import { plainScriptConstants } from './plain-script.ts';
import { readStoryMarkups } from './story-markup.ts';
import { type CsfSourceStory, storySource } from './story-source.ts';

export type { CsfSourceStory } from './story-source.ts';

export interface CsfSourceOptions {
  /** Rewrites an import source of the stories file, for CSF code written in another folder. */
  rewriteImport?: (source: string) => string;
}

export interface CsfSource {
  /** The generated CSF code, keeping the stories file's TypeScript syntax. */
  code: string;
  /** Stories with the addon's own snippets and warnings. */
  stories: CsfSourceStory[];
  /** The meta `id`, used for story ids when set. */
  metaId?: string;
}

/** Meta properties the Vue renderer's docgen reads. */
const META_KEYS = ['id', 'title', 'component', 'subcomponents', 'tags', 'args'];

/**
 * Generates CSF code from a `.stories.vue` file for the Vue renderer's docgen to read, not run. Script imports and the `const` declarations of the plain `<script>` are copied, so the renderer resolves the constants that args read; the analysis keeps their names apart from the story exports.
 *
 * @example
 * ```vue
 * <script setup lang="ts">
 * import preview from '#.storybook/preview';
 * import Button from './Button.vue';
 * const { Story } = preview.meta({ title: 'Button', component: Button });
 * </script>
 * <template>
 *   <Story name="Primary" :args="{ primary: true }" />
 * </template>
 * ```
 * becomes
 * ```ts
 * import Button from './Button.vue';
 *
 * export default {
 *   title: "Button",
 *   component: Button,
 * };
 *
 * export const Primary = {
 *   name: "Primary",
 *   args: { primary: true },
 * };
 * ```
 */
export function sfcToCsfSource(
  source: string,
  filename: string,
  options: CsfSourceOptions = {}
): CsfSource {
  const analysis = analyzeVueCsf(source, filename);
  const { metaStatement } = analysis;
  const imports = scriptImports(analysis, options.rewriteImport);
  const context = { analysis, imports, ...readStoryMarkups(source, filename, analysis) };

  const properties = Object.entries(metaStatement.properties)
    .filter(([key]) => META_KEYS.includes(key))
    .map(([key, range]) => {
      // Storybook core only reads these two as string literals: write their static value.
      const text = key === 'title' || key === 'id' ? analysis.meta[key] : undefined;
      return `${key}: ${text === undefined ? source.slice(range.start, range.end) : JSON.stringify(text)}`;
    });
  const constants = plainScriptConstants(source, filename);
  const lines = [
    ...imports.statements,
    '',
    ...(constants.length > 0 ? [...constants, ''] : []),
    // Keep the JSDoc above the meta call: it describes the component.
    ...(metaStatement.jsDoc ? [metaStatement.jsDoc] : []),
    'export default {',
    ...properties.map((property) => `  ${property},`),
    '};',
    '',
  ];
  const stories: CsfSourceStory[] = [];
  const resolved = resolveStories(analysis);
  for (const [index, story] of analysis.stories.entries()) {
    const { lines: storyLines, info } = storySource(story, resolved[index]!, context);
    lines.push(...storyLines, '');
    stories.push(info);
  }
  return {
    code: lines.join('\n'),
    stories,
    ...(analysis.meta.id !== undefined && { metaId: analysis.meta.id }),
  };
}
