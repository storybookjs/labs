import { describe, expect, it } from 'vite-plus/test';

import { CSF_PLUGIN_NAME, vueCsfPlugin } from './plugins/vite.ts';
import { viteFinal } from './preset.ts';

const names = async (plugins: unknown[]) => {
  const config = await viteFinal({ plugins: plugins as never });
  return (config.plugins as { name: string }[]).flat().map((plugin) => plugin.name);
};

describe('viteFinal', () => {
  it('adds the plugins after the ones of the project', async () => {
    const result = await names([
      { name: 'vite:vue' },
      [Promise.resolve({ name: 'nested' })],
      false,
    ]);
    expect(result.slice(0, 2)).toEqual(['vite:vue', 'nested']);
    expect(result.at(-1)).toBe(CSF_PLUGIN_NAME);
  });

  it('does not add them twice', async () => {
    const result = await names([{ name: 'vite:vue' }, vueCsfPlugin()]);
    expect(result.filter((name) => name === CSF_PLUGIN_NAME)).toHaveLength(1);
  });
});
