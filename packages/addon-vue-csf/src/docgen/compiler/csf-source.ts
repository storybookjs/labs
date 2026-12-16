import { analyzeVueCsf } from '../../compiler-shared/analyze/index.ts';
import { scriptImports } from './imports.ts';
import { readStoryMarkups } from './story-markup.ts';
import { type CsfSourceStory, storySource } from './story-source.ts';

export type { CsfSourceStory } from './story-source.ts';

export interface CsfSourceOptions {
  /**
   * Rewrites an import source of the stories file. Used when the CSF text is written somewhere
   * else than the stories file, so relative imports still point at the same modules.
   */
  rewriteImport?: (source: string) => string;
}

export interface CsfSource {
  /** The CSF text (TypeScript syntax is kept when the stories file uses it). */
  code: string;
  stories: CsfSourceStory[];
  /** The `id` of the meta, which the story ids start with when it has one. */
  metaId?: string;
}

/** The properties of the meta that the Vue renderer's docgen and snippets read. */
const META_KEYS = ['id', 'title', 'component', 'subcomponents', 'tags', 'args'];

/** Only imports are copied from the scripts: a template that uses their locals gets a warning. */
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
      // Core reads these two as string literals only.
      const text = key === 'title' || key === 'id' ? analysis.meta[key] : undefined;
      return `${key}: ${text === undefined ? source.slice(range.start, range.end) : JSON.stringify(text)}`;
    });
  const lines = [
    ...imports.statements,
    '',
    // The JSDoc above the meta call describes the component.
    ...(metaStatement.jsDoc ? [metaStatement.jsDoc] : []),
    'export default {',
    ...properties.map((property) => `  ${property},`),
    '};',
    '',
  ];
  const stories: CsfSourceStory[] = [];
  for (const story of analysis.stories) {
    const { lines: storyLines, info } = storySource(story, context);
    lines.push(...storyLines, '');
    stories.push(info);
  }
  return {
    code: lines.join('\n'),
    stories,
    ...(analysis.meta.id !== undefined && { metaId: analysis.meta.id }),
  };
}
