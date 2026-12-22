import { logger } from 'storybook/internal/node-logger';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { vueCsfPlugin } from './plugins/vite.ts';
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
    expect(result).toMatchInlineSnapshot(`
      [
        "vite:vue",
        "nested",
        "storybook:vue-csf:meta",
        "storybook:vue-csf:modules",
        "storybook:vue-csf",
      ]
    `);
  });

  it('does not add them twice', async () => {
    const result = await names([{ name: 'vite:vue' }, vueCsfPlugin()]);
    expect(result).toMatchInlineSnapshot(`
      [
        "vite:vue",
        "storybook:vue-csf:meta",
        "storybook:vue-csf:modules",
        "storybook:vue-csf",
      ]
    `);
  });

  it('removes the runtime compiler alias of the framework with `runtimeCompiler: false`', async () => {
    const plugins = [{ name: 'storybook:vue-template-compilation' }, { name: 'vite:vue' }];
    expect(await names(plugins)).toMatchInlineSnapshot(`
      [
        "storybook:vue-template-compilation",
        "vite:vue",
        "storybook:vue-csf:meta",
        "storybook:vue-csf:modules",
        "storybook:vue-csf",
      ]
    `);
    expect(await names(plugins, { runtimeCompiler: false })).toMatchInlineSnapshot(`
      [
        "vite:vue",
        "storybook:vue-csf:meta",
        "storybook:vue-csf:modules",
        "storybook:vue-csf",
        "storybook:vue-csf:templates",
      ]
    `);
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
