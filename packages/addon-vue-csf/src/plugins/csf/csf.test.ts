import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { join } from 'pathe';
import { describe, expect, it } from 'vite-plus/test';

import {
  fixture,
  handler,
  mainModule,
  otherModules,
  pluginContext,
  storiesFile,
} from '../__test__/helpers.ts';
import { vueCsfUnplugin } from '../index.ts';
import { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from '../shared/names.ts';
import { checkPluginOrder } from './index.ts';

/** The plugins of one `vueCsfPlugin()` call, as Vite gets them. */
function vitePlugins() {
  const plugins = [vueCsfUnplugin.vite(undefined)].flat();
  const named = (name: string) => plugins.find((plugin) => plugin.name === name)!;
  return { meta: named(META_PLUGIN_NAME), csf: named(CSF_PLUGIN_NAME) };
}

describe('the CSF plugin', () => {
  const source = readFileSync(fixture, 'utf8');

  it('turns the main module into a CSF factories module', async () => {
    const { meta, csf } = vitePlugins();
    await handler(meta.transform).call(pluginContext, source, fixture);
    const result = (await handler(csf.transform).call(
      pluginContext,
      `import _sfc_main from "${fixture}?vue&type=script&setup=true&lang.ts";\nexport default _sfc_main;\n`,
      fixture
    )) as { code: string };
    expect(result.code).toContain('const __vueCsf_story0 = __vueCsf_meta.story(');
    expect(result.code).toContain('const __vueCsf_meta = __vueCsf_metaOf(');
  });

  it.each(otherModules(fixture))('leaves %s alone', async (id) => {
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

  it('uses the analysis of the source the meta plugin got, not of the file on disk', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'vue-csf-')), 'B.stories.vue');
    writeFileSync(file, storiesFile('OnDisk'));
    const { meta, csf } = vitePlugins();
    const run = async (name: string) => {
      await handler(meta.transform).call(pluginContext, storiesFile(name), file);
      return (await handler(csf.transform).call(pluginContext, mainModule(file), file)) as {
        code: string;
      };
    };
    expect((await run('First')).code).toContain('export { __vueCsf_story0 as First }');
    const second = (await run('Second')).code;
    expect(second).toContain('export { __vueCsf_story0 as Second }');
    expect(second).not.toContain('First');
  });
});
