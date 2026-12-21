import { readFileSync } from 'node:fs';

import { compileScript, parse } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vite-plus/test';

import { expectBefore } from '../__test__/compile.ts';
import { fixture, handler, otherModules, pluginContext } from '../__test__/helpers.ts';
import { vueCsfUnplugin } from '../index.ts';
import { previewProxyId } from '../modules/compiler/preview-proxy.ts';
import { createPluginContext } from '../shared/context.ts';
import { META_PLUGIN_NAME } from '../shared/names.ts';
import { metaPlugin } from './index.ts';

/** The meta plugin as Vite gets it. */
const vitePlugin = () =>
  [vueCsfUnplugin.vite(undefined)].flat().find((plugin) => plugin.name === META_PLUGIN_NAME)!;

describe('the meta plugin', () => {
  const source = readFileSync(fixture, 'utf8');

  it('moves the meta call of the stories file before the Vue plugin compiles it', async () => {
    const result = (await handler(vitePlugin().transform).call(pluginContext, source, fixture)) as {
      code: string;
      map: unknown;
    };
    expect(result.code.startsWith('<script lang="ts">\n')).toBe(true);
    expect(result.code).toContain(
      `import __vueCsf_preview from "${previewProxyId('/project/.storybook/preview.ts', 'default')}";`
    );
    expect(result.code).toContain('const __vueCsf_meta = __vueCsf_preview.meta({');
    expect(result.map).toBeDefined();
    // What the Vue plugin compiles from it keeps the meta out of setup().
    const { descriptor } = parse(result.code, { filename: fixture });
    const compiled = compileScript(descriptor, { id: 'abc', inlineTemplate: true }).content;
    expectBefore(compiled, '__vueCsf_preview.meta(', 'setup(');
  });

  it.each(otherModules(fixture))('leaves %s alone', async (id) => {
    expect(
      await handler(vitePlugin().transform).call(pluginContext, 'export default "x"', id)
    ).toBeUndefined();
  });

  it('reports a preview import it cannot resolve', async () => {
    await expect(
      handler(vitePlugin().transform).call({ resolve: async () => null }, source, fixture)
    ).rejects.toThrow(/could not resolve the preview import "#\.storybook\/preview"/);
    const line = source.split('\n').findIndex((text) => text.includes("'#.storybook/preview'")) + 1;
    await expect(
      handler(vitePlugin().transform).call({ resolve: async () => null }, source, fixture)
    ).rejects.toThrow(expect.objectContaining({ loc: { file: fixture, line, column: 20 } }));
  });

  it('reports a bundler that cannot resolve imports from a plugin', async () => {
    const { transform } = metaPlugin(createPluginContext());
    await expect(handler(transform).call({}, source, fixture)).rejects.toThrow(/need Vite/);
  });
});
