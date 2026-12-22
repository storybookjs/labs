import { getComponentIdFromEntry } from 'storybook/internal/common';
import type { IndexEntry } from 'storybook/internal/types';

import { csfCacheError } from './cache/restore.ts';

/** Payload of a stories file whose CSF file cannot be generated, the same for docgen and story docs. */
export function failedPayload(
  entry: IndexEntry,
  importPath: string,
  error: unknown
): { id: string; name: string; path: string; error: { name: string; message: string } } {
  return {
    id: getComponentIdFromEntry(entry),
    name: entry.title.split('/').at(-1)!,
    path: importPath,
    error: csfCacheError(importPath, error),
  };
}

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
