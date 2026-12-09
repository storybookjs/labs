import type { Indexer } from 'storybook/internal/types';
import type { InlineConfig, Plugin } from 'vite';

import { createVueCsfIndexer } from './indexer.ts';
import { CSF_PLUGIN_NAME, vueCsfPlugin } from './plugins/vite.ts';

async function flattenPlugins(plugins: unknown): Promise<unknown[]> {
  const value = await plugins;
  return Array.isArray(value) ? (await Promise.all(value.map(flattenPlugins))).flat() : [value];
}

export const viteFinal = async (config: InlineConfig): Promise<InlineConfig> => {
  const plugins = (await flattenPlugins(config.plugins ?? [])).filter(Boolean) as Plugin[];
  return plugins.some((plugin) => plugin.name === CSF_PLUGIN_NAME)
    ? config
    : { ...config, plugins: [...plugins, ...vueCsfPlugin()] };
};

export const experimental_indexers = async (existing: Indexer[] = []): Promise<Indexer[]> => [
  createVueCsfIndexer(),
  ...existing,
];
