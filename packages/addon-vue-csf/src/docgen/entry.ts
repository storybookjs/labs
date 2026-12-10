/** Story files the docgen and story-docs providers of the addon read. */
export const VUE_CSF_STORY_FILE_TEST: RegExp = /\.stories\.vue$/;

/** The entry with its story file replaced, for a story or an attached docs entry. */
export function withStoryFile<T extends { type: string }>(entry: T, importPath: string): T {
  if (entry.type === 'story') return { ...entry, importPath };
  const docs = entry as T & { storiesImports?: string[] };
  return docs.storiesImports
    ? { ...docs, storiesImports: [importPath, ...docs.storiesImports.slice(1)] }
    : entry;
}
