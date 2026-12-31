import { describe, expect, it } from 'vite-plus/test';

import {
  handler,
  mainModule,
  otherModules,
  pluginContext,
  storiesFile,
  vitePlugins,
} from '../__test__/helpers.ts';
import { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from '../shared/names.ts';
import { checkPluginOrder } from './index.ts';

describe('the CSF plugin', () => {
  // Not on disk: the source comes from the bundler.
  const file = '/project/src/A.stories.vue';

  it('turns the main module into a CSF factories module, with the stories the meta plugin got last', async () => {
    const { meta, csf } = vitePlugins();
    const run = async (name: string) => {
      await handler(meta.transform).call(pluginContext, storiesFile(name), file);
      const result = await handler(csf.transform).call(pluginContext, mainModule(file), file);
      return (result as { code: string }).code;
    };
    expect(await run('First')).toMatchInlineSnapshot(`
      "import { readStories as __vueCsf_readStories, metaOf as __vueCsf_metaOf } from "@storybook/addon-vue-csf/internal/runtime";
      import _sfc_main from "/project/src/A.stories.vue?vue&type=script&setup=true";
      const __vueCsf_component = _sfc_main;

      const __vueCsf_meta = __vueCsf_metaOf("BU3qdvsRzLYTKqPT", "A.stories.vue");
      const __vueCsf_info = {"filename":"A.stories.vue","importPath":"./src/A.stories.vue","stories":[{"exportName":"First","chain":["First"],"content":"First","render":"component","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["First"], name: "First", tags: [] });
      export { __vueCsf_story0 as First };
      export const __namedExportsOrder = ["First"];
      "
    `);
    expect(await run('Second')).toMatchInlineSnapshot(`
      "import { readStories as __vueCsf_readStories, metaOf as __vueCsf_metaOf } from "@storybook/addon-vue-csf/internal/runtime";
      import _sfc_main from "/project/src/A.stories.vue?vue&type=script&setup=true";
      const __vueCsf_component = _sfc_main;

      const __vueCsf_meta = __vueCsf_metaOf("BU3qdvsRzLYTKqPT", "A.stories.vue");
      const __vueCsf_info = {"filename":"A.stories.vue","importPath":"./src/A.stories.vue","stories":[{"exportName":"Second","chain":["Second"],"content":"Second","render":"component","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["Second"], name: "Second", tags: [] });
      export { __vueCsf_story0 as Second };
      export const __namedExportsOrder = ["Second"];
      "
    `);
  });

  it.each(otherModules(file))('leaves %s alone', async (id) => {
    expect(
      await handler(vitePlugins().csf.transform).call(pluginContext, 'export default "x"', id)
    ).toBeUndefined();
  });

  it('checks the place of the plugins around @vitejs/plugin-vue', () => {
    const order = (names: string[]) => () => checkPluginOrder(names.map((name) => ({ name })));
    const first = [META_PLUGIN_NAME, MODULES_PLUGIN_NAME];
    expect(order([...first, 'vite:vue', CSF_PLUGIN_NAME])).not.toThrow();
    expect(order([...first, CSF_PLUGIN_NAME, 'vite:vue'])).toThrow(/must come after/);
    expect(order([MODULES_PLUGIN_NAME, 'vite:vue', META_PLUGIN_NAME, CSF_PLUGIN_NAME])).toThrow(
      /must come before/
    );
    expect(order([MODULES_PLUGIN_NAME, 'vite:vue', CSF_PLUGIN_NAME])).toThrow(/must come before/);
    expect(order([META_PLUGIN_NAME, 'vite:vue', CSF_PLUGIN_NAME])).toThrow(
      /storybook:vue-csf:modules was not found/
    );
    expect(order([...first, CSF_PLUGIN_NAME])).toThrow(/was not found/);
  });
});
