import { getComponentIdFromEntry, getStoryImportPathFromEntry } from 'storybook/internal/common';
import { storyNameFromExport, toId } from 'storybook/internal/csf';
import { logger } from 'storybook/internal/node-logger';
import type {
  DocgenProviderDescriptor,
  Options,
  StoryDocsPayload,
  StoryDocsProvider,
} from 'storybook/internal/types';

import { packageFile } from '../shared/package-files.ts';
import { type CsfCacheFile, writeCsfCacheFile } from './cache/index.ts';
import { csfCacheError } from './cache/restore.ts';
import { VUE_CSF_STORY_FILE_TEST, withStoryFile } from './entry.ts';
import { escapeRegExp } from './compiler/text.ts';

/** Story info passed to a {@link SnippetHook}. */
export interface SnippetContext {
  /** The story of the snippet. */
  story: { id: string; name: string; exportName?: string };
  /** Import path of the `.stories.vue` file (`./src/Button.stories.vue`). */
  importPath: string;
  /** Name of the documented component. */
  componentName: string;
  /** The snippet line importing the component, if any. */
  importStatement?: string;
}

/** Customizes a story snippet. Return `undefined` to keep the original. */
export type SnippetHook = (snippet: string, context: SnippetContext) => string | undefined;

export const DOCGEN_WORKER: string = packageFile('./internal/docgen-worker');

/**
 * Creates a story-docs provider that documents `.stories.vue` files through their generated CSF file. Only active with this addon's docgen worker.
 */
export function createVueCsfStoryDocsProvider(hook?: SnippetHook) {
  return async (nextStoryDocs: StoryDocsProvider, options: Options): Promise<StoryDocsProvider> => {
    const descriptors = await options.presets.apply<DocgenProviderDescriptor[]>(
      'experimental_docgenProvider',
      []
    );
    // Same condition as the renderers' own providers: only active with this addon's docgen worker.
    if (!descriptors.some((descriptor) => descriptor.moduleSpecifier === DOCGEN_WORKER)) {
      return nextStoryDocs;
    }
    const extract: StoryDocsProvider['extract'] = async (input) => {
      const importPath = getStoryImportPathFromEntry(input.entry);
      if (!importPath || !VUE_CSF_STORY_FILE_TEST.test(importPath)) {
        return nextStoryDocs.extract(input);
      }
      let cache: CsfCacheFile;
      try {
        cache = await writeCsfCacheFile(importPath);
      } catch (error) {
        // Report the failure on the stories file, the same way the docgen worker does.
        return {
          id: getComponentIdFromEntry(input.entry),
          name: input.entry.title.split('/').at(-1)!,
          path: importPath,
          stories: {},
          error: csfCacheError(importPath, error),
        };
      }
      const payload = await nextStoryDocs.extract({
        entry: withStoryFile(input.entry, cache.cacheImportPath),
      });
      return payload && finishStoryDocs(payload, cache, { title: input.entry.title, hook });
    };
    return { ...nextStoryDocs, extract };
  };
}

/**
 * Points the renderer's story-docs payload back at the stories file, adds the addon's snippets and warnings, and applies the snippet hook. Story ids use the meta `id`, else `title`.
 */
export function finishStoryDocs(
  payload: StoryDocsPayload,
  cache: Pick<CsfCacheFile, 'importPath' | 'stories' | 'metaId' | 'restore' | 'restoreMessage'>,
  { title, hook }: { title: string; hook?: SnippetHook }
): StoryDocsPayload {
  const byId = new Map(
    cache.stories.map((story) => [
      toId(cache.metaId ?? title, storyNameFromExport(story.exportName)),
      story,
    ])
  );
  const componentName = payload.name;
  const stories = Object.fromEntries(
    Object.entries(payload.stories).map(([id, doc]) => {
      const info = byId.get(id);
      // `as-child` stories render static markup that the renderer's args-based builder cannot produce, so the addon builds their snippet itself; other stories use the renderer's.
      const own = info?.snippet;
      const restored = doc.snippet === undefined ? undefined : cache.restore(doc.snippet);
      let snippet = own ?? restored;
      const warnings = [
        ...(doc.warning && own === undefined ? [cache.restore(doc.warning)] : []),
        ...(info?.warnings ?? []),
      ];
      if (snippet !== undefined && hook) {
        const importStatement = snippet.match(
          new RegExp(
            `^import [^\\n]*\\b${escapeRegExp(componentName)}\\b[^\\n]* from [^\\n]*;$`,
            'm'
          )
        )?.[0];
        try {
          snippet =
            hook(snippet, {
              story: { id, name: doc.name, exportName: info?.exportName },
              importPath: cache.importPath,
              componentName,
              importStatement,
            }) ?? snippet;
        } catch (error) {
          logger.warn(
            `The Vue CSF snippet hook failed for the story "${doc.name}"${info ? ` (${info.exportName})` : ''} of ${cache.importPath}; its snippet is kept as is. ${error instanceof Error ? error.message : String(error)}`
          );
        }
      }
      // The renderer's `template` only matches its own snippet: drop it when the addon or the hook replaced the snippet.
      const { warning: _warning, template, ...rest } = doc;
      return [
        id,
        {
          ...rest,
          ...(template &&
            snippet === restored && {
              template: template.map((segment) =>
                typeof segment === 'string' ? cache.restore(segment) : segment
              ),
            }),
          ...(snippet !== undefined && { snippet }),
          ...(warnings.length > 0 && { warning: warnings.join(' ') }),
          ...(doc.error && {
            error: { name: doc.error.name, message: cache.restoreMessage(doc.error.message) },
          }),
        },
      ];
    })
  );
  return {
    ...payload,
    name: componentName,
    path: cache.importPath,
    ...(payload.import !== undefined && { import: cache.restore(payload.import) }),
    ...(payload.error && {
      error: { name: payload.error.name, message: cache.restoreMessage(payload.error.message) },
    }),
    stories,
  };
}
