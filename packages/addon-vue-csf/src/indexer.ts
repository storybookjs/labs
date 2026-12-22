import { readFile } from 'node:fs/promises';

import { storyNameFromExport } from 'storybook/internal/csf';
import type { IndexInput, Indexer } from 'storybook/internal/types';

import { analyzeVueCsf } from './compiler-shared/analyze/index.ts';
import { storyTags } from './compiler-shared/analyze/stories.ts';
import { STORIES_FILE } from './shared/stories-file.ts';

export function createVueCsfIndexer(): Indexer {
  return {
    test: STORIES_FILE,
    createIndex: async (fileName, { makeTitle }) => {
      const source = await readFile(fileName, 'utf8');
      return indexVueCsf(source, fileName, makeTitle);
    },
  };
}

export function indexVueCsf(
  source: string,
  fileName: string,
  makeTitle: (userTitle?: string) => string
): IndexInput[] {
  const { meta, stories } = analyzeVueCsf(source, fileName);
  const title = makeTitle(meta.title);
  return stories.map((story) => ({
    type: 'story',
    importPath: fileName,
    exportName: story.exportName,
    name: story.name ?? storyNameFromExport(story.exportName),
    title,
    ...(meta.id !== undefined && { metaId: meta.id }),
    tags: [...meta.tags, ...storyTags(story, stories)],
  }));
}
