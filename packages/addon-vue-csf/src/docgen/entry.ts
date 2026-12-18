/** Matches `.stories.vue` files. */
export const VUE_CSF_STORY_FILE_TEST: RegExp = /\.stories\.vue$/;

/**
 * Returns a copy of an index entry pointing at `importPath` instead of its stories file.
 *
 * - Story entry: replaces `importPath`.
 * - Docs entry: replaces the first `storiesImports` item.
 * - Other entries: unchanged.
 */
export function withStoryFile<T extends { type: string }>(entry: T, importPath: string): T {
  if (entry.type === 'story') return { ...entry, importPath };
  const docs = entry as T & { storiesImports?: string[] };
  return docs.storiesImports
    ? { ...docs, storiesImports: [importPath, ...docs.storiesImports.slice(1)] }
    : entry;
}
