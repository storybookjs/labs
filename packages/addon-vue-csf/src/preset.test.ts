import { describe, expect, it } from 'vite-plus/test';

import { TEMPLATES_PLUGIN_NAME } from './plugins/shared/names.ts';
import { CSF_PLUGIN_NAME, vueCsfPlugin } from './plugins/vite.ts';
import { viteFinal, type VueCsfAddonOptions } from './preset.ts';

const names = async (plugins: unknown[], options: VueCsfAddonOptions = {}) => {
  const config = await viteFinal({ plugins: plugins as never }, options as never);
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

  it('removes the runtime compiler alias of the framework with `runtimeCompiler: false`', async () => {
    const plugins = [{ name: 'storybook:vue-template-compilation' }, { name: 'vite:vue' }];
    expect(await names(plugins)).toContain('storybook:vue-template-compilation');
    const result = await names(plugins, { runtimeCompiler: false });
    expect(result).not.toContain('storybook:vue-template-compilation');
    expect(result.at(-1)).toBe(TEMPLATES_PLUGIN_NAME);
  });
});
