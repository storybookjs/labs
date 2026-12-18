import { getComponentIdFromEntry, getStoryImportPathFromEntry } from 'storybook/internal/common';
import type { DocgenMiddleware, DocgenPayload } from 'storybook/internal/types';

import { resolve } from 'pathe';

import { type CsfCacheFile, writeCsfCacheFile } from './cache/index.ts';
import { toImportPath } from './cache/paths.ts';
import { csfCacheError } from './cache/restore.ts';
import { VUE_CSF_STORY_FILE_TEST, withStoryFile } from './entry.ts';

/** Creates a docgen middleware that documents `.stories.vue` files through their CSF file. */
export function createDocgenProvider(): DocgenMiddleware {
  return (nextDocgen) => async (input) => {
    const importPath = getStoryImportPathFromEntry(input.entry);
    if (!importPath || !VUE_CSF_STORY_FILE_TEST.test(importPath)) return nextDocgen(input);
    let cache: CsfCacheFile;
    try {
      cache = await writeCsfCacheFile(importPath);
    } catch (error) {
      // Report the failure on the stories file, the same way the story-docs provider does.
      return {
        id: getComponentIdFromEntry(input.entry),
        name: input.entry.title.split('/').at(-1)!,
        path: importPath,
        jsDocTags: {},
        error: csfCacheError(importPath, error),
      };
    }
    const payload = await nextDocgen({ entry: withStoryFile(input.entry, cache.cacheImportPath) });
    return payload && restoreDocgen(payload, cache, importPath);
  };
}

function restoreDocgen(
  payload: DocgenPayload,
  { restore, restoreMessage }: Pick<CsfCacheFile, 'restore' | 'restoreMessage'>,
  importPath: string
): DocgenPayload {
  const restoreError = <T extends { error?: { name: string; message: string } }>(value: T): T =>
    value.error
      ? {
          ...value,
          error: { name: value.error.name, message: restoreMessage(value.error.message) },
        }
      : value;
  return restoreError({
    ...payload,
    path: importPath,
    ...(payload.subcomponents && {
      subcomponents: Object.fromEntries(
        Object.entries(payload.subcomponents).map(([name, subcomponent]) => [
          name,
          restoreError({
            ...subcomponent,
            // The renderer resolved it from the CSF file: show the same file from the project.
            path: toImportPath(resolve(subcomponent.path), process.cwd()),
            ...(subcomponent.import !== undefined && { import: restore(subcomponent.import) }),
          }),
        ])
      ),
    }),
  });
}
