import { getStoryImportPathFromEntry } from 'storybook/internal/common';
import { storyNameFromExport, toId } from 'storybook/internal/csf';
import { type SnippetTemplate, stripHoles } from 'storybook/internal/docs-tools';
import { logger } from 'storybook/internal/node-logger';
import type {
  DocgenProviderDescriptor,
  Options,
  StoryDocsPayload,
  StoryDocsProvider,
  StoryDocsProviderInput,
} from 'storybook/internal/types';

import { escapeRegExp } from '../shared/escape-regexp.ts';
import { packageFile } from '../shared/package-files.ts';
import { STORIES_FILE } from '../shared/stories-file.ts';
import { type CsfCacheFile, writeCsfCacheFile } from './cache/index.ts';
import { unescapeComment } from './compiler/text.ts';
import { failedPayload, withStoryFile } from './entry.ts';
import { wrapProvider } from './provider-shape.ts';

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

/** Customizes a story snippet, and may run on the code parts of its live template. Return `undefined` to keep the original. */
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
    // Typed for the Storybook this package is built with; `wrapProvider` handles both call shapes.
    const extract = wrapProvider<StoryDocsProviderInput, StoryDocsPayload>(
      (input: never) => (nextStoryDocs.extract as (input: never) => unknown)(input),
      async (input) => {
        const importPath = getStoryImportPathFromEntry(input.entry);
        if (!importPath || !STORIES_FILE.test(importPath)) return { input };
        let cache: CsfCacheFile;
        try {
          cache = await writeCsfCacheFile(importPath);
        } catch (error) {
          return { payload: { ...failedPayload(input.entry, importPath, error), stories: {} } };
        }
        return {
          input: { ...input, entry: withStoryFile(input.entry, cache.cacheImportPath) },
          finish: (payload) => finishStoryDocs(payload, cache, { title: input.entry.title, hook }),
        };
      }
    ) as unknown as StoryDocsProvider['extract'];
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
  const componentWord = new RegExp(`\\b${escapeRegExp(componentName)}\\b`);
  // Stories whose template the hooked snippet cannot be mapped onto.
  const unfollowed: string[] = [];
  // Stories whose template the hook threw on, with the error.
  const failed: string[] = [];
  const stories = Object.fromEntries(
    Object.entries(payload.stories).map(([id, doc]) => {
      const info = byId.get(id);
      // `as-child` stories render static markup that the renderer's args-based builder cannot produce, so the addon builds their snippet itself; other stories use the renderer's.
      const own = info?.snippet;
      const restored =
        doc.snippet === undefined || info?.rendersNothing ? undefined : cache.restore(doc.snippet);
      let snippet = own ?? restored;
      // The renderer's `template` only matches its own snippet.
      let template =
        restored !== undefined && snippet === restored
          ? doc.template?.map((segment) =>
              typeof segment === 'string' ? cache.restore(segment) : segment
            )
          : undefined;
      const warnings = [
        ...(doc.warning && own === undefined ? [cache.restore(doc.warning)] : []),
        ...(info?.warnings ?? []),
      ];
      if (snippet !== undefined && hook) {
        const context: SnippetContext = {
          story: { id, name: doc.name, exportName: info?.exportName },
          importPath: cache.importPath,
          componentName,
          importStatement: snippet.split('\n').find((line) => {
            const from = line.lastIndexOf(' from ');
            return (
              line.startsWith('import ') &&
              line.endsWith(';') &&
              from !== -1 &&
              componentWord.test(line.slice(0, from))
            );
          }),
        };
        const original = snippet;
        try {
          snippet = hook(snippet, context) ?? snippet;
        } catch (error) {
          logger.warn(
            `The Vue CSF snippet hook failed for the story "${doc.name}"${info ? ` (${info.exportName})` : ''} of ${cache.importPath}; its snippet is kept as is. ${error instanceof Error ? error.message : String(error)}`
          );
        }
        if (template && snippet !== original) {
          const hooked = hookTemplate(
            template,
            original,
            snippet,
            (text) => hook(text, context) ?? text
          );
          if (hooked instanceof Error) failed.push(`"${doc.name}" (${hooked.message})`);
          else if (!hooked) unfollowed.push(`"${doc.name}"`);
          template = hooked instanceof Error ? undefined : hooked;
        }
      }
      const { warning: _warning, template: _template, snippet: _snippet, ...rest } = doc;
      return [
        id,
        {
          ...rest,
          ...(doc.description !== undefined && { description: unescapeComment(doc.description) }),
          ...(template && { template }),
          ...(snippet !== undefined && { snippet }),
          ...(warnings.length > 0 && { warning: warnings.join(' ') }),
          ...(doc.error && {
            error: { name: doc.error.name, message: cache.restoreMessage(doc.error.message) },
          }),
        },
      ];
    })
  );
  if (unfollowed.length > 0 || failed.length > 0) {
    logger.warn(
      [
        `The Vue CSF snippet hook changed snippets of ${cache.importPath} that update with the controls; these do not update anymore.`,
        ...(unfollowed.length > 0
          ? [`Their templates cannot follow the change: ${unfollowed.join(', ')}.`]
          : []),
        ...(failed.length > 0
          ? [`The hook failed on a part of their templates: ${failed.join(', ')}.`]
          : []),
      ].join(' ')
    );
  }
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

/** The length of the common start of `a` and `b`, at most `max`. */
function commonStart(a: string, b: string, max: number): number {
  let length = 0;
  while (length < max && a[length] === b[length]) length++;
  return length;
}

/** The length of the common end of `a` and `b`, at most `max`. */
function commonEnd(a: string, b: string, max: number): number {
  let length = 0;
  while (length < max && a[a.length - 1 - length] === b[b.length - 1 - length]) length++;
  return length;
}

/** Puts the change from `before` to `after` into the code part of `template` that holds all of it. */
function mapChange(
  template: SnippetTemplate,
  before: string,
  after: string
): SnippetTemplate | undefined {
  const start = commonStart(before, after, Math.min(before.length, after.length));
  const end = commonEnd(before, after, Math.min(before.length, after.length) - start);
  const removedEnd = before.length - end;
  const inserted = after.slice(start, after.length - end);
  let offset = 0;
  for (const [index, segment] of template.entries()) {
    const text = typeof segment === 'string' ? segment : segment.text;
    if (typeof segment === 'string' && offset <= start && removedEnd <= offset + text.length) {
      return template.with(
        index,
        segment.slice(0, start - offset) + inserted + segment.slice(removedEnd - offset)
      );
    }
    offset += text.length;
  }
  return undefined;
}

/**
 * The template of `after`, a snippet the hook made from `before`: the change is put into the code part that holds it, or else the hook runs on each code part. Returns `undefined` when neither gives `after`, and the error when the hook throws on a part.
 */
function hookTemplate(
  template: SnippetTemplate,
  before: string,
  after: string,
  hook: (text: string) => string
): SnippetTemplate | Error | undefined {
  const mapped = mapChange(template, before, after);
  if (mapped && stripHoles(mapped) === after) return mapped;
  let hooked: SnippetTemplate;
  try {
    hooked = template.map((segment) => (typeof segment === 'string' ? hook(segment) : segment));
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
  return stripHoles(hooked) === after ? hooked : undefined;
}
