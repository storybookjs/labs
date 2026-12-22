import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vite-plus/test';

import { sourceLineOf } from '../__test__/compile.ts';
import {
  fixture,
  handler,
  otherModules,
  pluginContext,
  storiesFile,
  vitePlugins,
} from '../__test__/helpers.ts';
import { createPluginContext } from '../shared/context.ts';
import type { TransformVueCsfResult } from '../shared/generated-code.ts';
import { metaPlugin } from './index.ts';

const transform = (code: string, id: string, context: unknown = pluginContext) =>
  handler(vitePlugins().meta.transform).call(context, code, id);

describe('the meta plugin', () => {
  const source = readFileSync(fixture, 'utf8');

  it('moves the meta call of the stories file before the Vue plugin compiles it', async () => {
    const result = (await transform(
      storiesFile('A'),
      '/project/src/A.stories.vue'
    )) as TransformVueCsfResult;
    expect(result.code).toMatchInlineSnapshot(`
      "<script>
      import __vueCsf_preview from "virtual:vue-csf/WyIvcHJvamVjdC8uc3Rvcnlib29rL3ByZXZpZXcudHMiLCJkZWZhdWx0Il0/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({});
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "BU3qdvsRzLYTKqPT");
      </script>
      <script setup>
      import preview from '#.storybook/preview';

      </script>
      <template><Story name="A" /></template>
      "
    `);
    expect(sourceLineOf(result, 'const __vueCsf_meta')).toBe('const { Story } = preview.meta({});');
  });

  it.each(otherModules(fixture))('leaves %s alone', async (id) => {
    expect(await transform('export default "x"', id)).toBeUndefined();
  });

  it('reports a preview import it cannot resolve', async () => {
    await expect(transform(source, fixture, { resolve: async () => null })).rejects.toThrow(
      /could not resolve the preview import "#\.storybook\/preview"/
    );
    const line = source.split('\n').findIndex((text) => text.includes("'#.storybook/preview'")) + 1;
    await expect(transform(source, fixture, { resolve: async () => null })).rejects.toThrow(
      expect.objectContaining({ loc: { file: fixture, line, column: 20 } })
    );
  });

  it('reports a bundler that cannot resolve imports from a plugin', async () => {
    const plugin = metaPlugin(createPluginContext());
    await expect(handler(plugin.transform).call({}, source, fixture)).rejects.toThrow(/need Vite/);
  });
});
