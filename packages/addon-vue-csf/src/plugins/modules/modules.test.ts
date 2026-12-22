import { fileURLToPath } from 'mlly';
import { describe, expect, it } from 'vite-plus/test';

import { handler, pluginContext, vitePlugins } from '../__test__/helpers.ts';
import { loadPreviewProxy, previewProxyId } from './compiler/preview-proxy.ts';

describe('the modules plugin', () => {
  it('round-trips the resolved preview id and imported name through the proxy module id', async () => {
    const plugin = vitePlugins().modules;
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
      const resolvedId = await handler(plugin.resolveId).call(pluginContext, id, undefined, {});
      expect(resolvedId).toBe(`\0${id}`);
      expect(await handler(plugin.load).call(pluginContext, resolvedId)).toBe(expected);
      expect(loadPreviewProxy(id)).toBe(expected);
    }
  });

  it('resolves the runtime to its built file', async () => {
    const plugin = vitePlugins().modules;
    const resolved = await handler(plugin.resolveId).call(
      pluginContext,
      '@storybook/addon-vue-csf/internal/runtime',
      undefined,
      {}
    );
    expect(resolved).toBe(
      fileURLToPath(new URL('../../../dist/internal/runtime.mjs', import.meta.url))
    );
  });

  it('leaves other imports to the bundler', async () => {
    const plugin = vitePlugins().modules;
    for (const id of ['vue', './Button.vue', '@storybook/addon-vue-csf/internal/runtime-other']) {
      expect(
        await handler(plugin.resolveId).call(pluginContext, id, undefined, {})
      ).toBeUndefined();
    }
    expect(await handler(plugin.load).call(pluginContext, '/p/Button.vue')).toBeUndefined();
  });
});
