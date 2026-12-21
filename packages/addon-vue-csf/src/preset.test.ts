import { logger } from 'storybook/internal/node-logger';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { TEMPLATES_PLUGIN_NAME } from './plugins/shared/names.ts';
import { CSF_PLUGIN_NAME, vueCsfPlugin } from './plugins/vite.ts';
import { viteFinal, type VueCsfAddonOptions } from './preset.ts';

const names = async (plugins: unknown[], options: VueCsfAddonOptions = {}) => {
  const config = await viteFinal({ plugins: plugins as never }, options as never);
  return (config.plugins as { name: string }[]).flat().map((plugin) => plugin.name);
};

describe('viteFinal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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

  it('warns with `runtimeCompiler: false` when the runtime compiler alias of the framework is missing', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    await names([{ name: 'storybook:vue-template-compilation' }], { runtimeCompiler: false });
    await names([{ name: 'vite:vue' }]);
    expect(warn).not.toHaveBeenCalled();
    await names([{ name: 'vite:vue' }], { runtimeCompiler: false });
    expect(warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "[@storybook/addon-vue-csf] \`runtimeCompiler: false\` removes the Vite plugin storybook:vue-template-compilation of the framework, which aliases \`vue\` to \`vue/dist/vue.esm-bundler.js\` (Vue with its runtime compiler), but it was not found. Check how the framework aliases \`vue\`: if it still does under another name, Vue's runtime compiler is still bundled.",
        ],
      ]
    `);
  });
});
