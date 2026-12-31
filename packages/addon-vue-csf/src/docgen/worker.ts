import { getStoryImportPathFromEntry } from 'storybook/internal/common';
import type {
  DocgenMiddleware,
  DocgenPayload,
  DocgenProviderInput,
} from 'storybook/internal/types';

import { resolve } from 'pathe';

import { toImportPath } from '../shared/import-path.ts';
import { STORIES_FILE } from '../shared/stories-file.ts';
import { type CsfCacheFile, writeCsfCacheFile } from './cache/index.ts';
import { failedPayload, withStoryFile } from './entry.ts';
import { wrapProvider } from './provider-shape.ts';

/** Creates a docgen middleware that documents `.stories.vue` files through their CSF file. */
export function createDocgenProvider(): DocgenMiddleware {
  const middleware = (nextDocgen: unknown) =>
    wrapProvider<DocgenProviderInput, DocgenPayload>(nextDocgen, async (input) => {
      const importPath = getStoryImportPathFromEntry(input.entry);
      if (!importPath || !STORIES_FILE.test(importPath)) return { input };
      let cache: CsfCacheFile;
      try {
        cache = await writeCsfCacheFile(importPath);
      } catch (error) {
        return { payload: { ...failedPayload(input.entry, importPath, error), jsDocTags: {} } };
      }
      return {
        input: { ...input, entry: withStoryFile(input.entry, cache.cacheImportPath) },
        finish: (payload) => restoreDocgen(payload, cache, importPath),
      };
    });
  // Typed for the Storybook this package is built with; `wrapProvider` handles both call shapes.
  return middleware as unknown as DocgenMiddleware;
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
