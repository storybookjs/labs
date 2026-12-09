import { describe, expect, it } from 'vite-plus/test';

import { handler, pluginContext } from '../__test__/helpers.ts';
import { vueCsfUnplugin } from '../index.ts';
import { MODULES_PLUGIN_NAME } from '../shared/names.ts';
import { loadPreviewProxy, previewProxyId } from './compiler/preview-proxy.ts';

/** The modules plugin as Vite gets it. */
const vitePlugin = () =>
  [vueCsfUnplugin.vite(undefined)].flat().find((plugin) => plugin.name === MODULES_PLUGIN_NAME)!;

describe('the modules plugin', () => {
  it('round-trips the resolved preview id and imported name through the proxy module id', async () => {
    const plugin = vitePlugin();
    for (const [resolved, imported, expected] of [
      [
        '/p/.storybook/preview.ts',
        'default',
        'export { default } from "/p/.storybook/preview.ts";\n',
      ],
      ['/p/sb.ts?x=1', 'preview', 'export { preview as default } from "/p/sb.ts?x=1";\n'],
      ['/p/sb.ts', 'a-b', 'export { "a-b" as default } from "/p/sb.ts";\n'],
    ] as const) {
      const id = previewProxyId(resolved, imported);
      expect(id).toMatch(/^virtual:vue-csf\/[\w-]+\/preview$/);
      const resolvedId = await handler(plugin.resolveId).call(pluginContext, id, undefined, {});
      expect(resolvedId).toBe(`\0${id}`);
      expect(await handler(plugin.load).call(pluginContext, resolvedId)).toBe(expected);
      expect(loadPreviewProxy(id)).toBe(expected);
    }
  });

  it('resolves the runtime to a file, before Vite (and its dependency optimizer) does', async () => {
    const plugin = vitePlugin();
    expect(plugin.enforce).toBe('pre');
    const resolved = await handler(plugin.resolveId).call(
      pluginContext,
      '@storybook/addon-vue-csf/internal/runtime',
      undefined,
      {}
    );
    expect(resolved).toMatch(/\/dist\/internal\/runtime\.mjs$/);
    expect(resolved).not.toContain('\\');
  });

  it('leaves other imports to the bundler', async () => {
    const plugin = vitePlugin();
    for (const id of ['vue', './Button.vue', '@storybook/addon-vue-csf/internal/runtime-other']) {
      expect(
        await handler(plugin.resolveId).call(pluginContext, id, undefined, {})
      ).toBeUndefined();
    }
    expect(await handler(plugin.load).call(pluginContext, '/p/Button.vue')).toBeUndefined();
  });
});
