import type { Indexer } from 'storybook/internal/types';

import { createVueCsfIndexer } from './indexer.ts';

export const experimental_indexers = async (existing: Indexer[] = []): Promise<Indexer[]> => [
  createVueCsfIndexer(),
  ...existing,
];
