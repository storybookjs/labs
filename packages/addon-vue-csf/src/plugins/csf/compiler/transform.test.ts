import { fileURLToPath } from 'mlly';
import { loadCsf, vitestTransform } from 'storybook/internal/csf-tools';
import { describe, expect, it } from 'vite-plus/test';

import { analyzeVueCsf } from '../../../compiler-shared/analyze/index.ts';
import { compile, filename, root, simple, source } from '../../__test__/compile.ts';
import { transformVueCsf } from './transform.ts';

const snapshot = (name: string) =>
  fileURLToPath(new URL(`./__fixtures__/${name}.snapshot`, import.meta.url));

/** The main module plugin-vue emits in a build when it compiles the script into its own module. */
const splitOutput = `import _sfc_main from "${filename}?vue&type=script&setup=true&lang.ts";\nexport * from "${filename}?vue&type=script&setup=true&lang.ts";\nexport default _sfc_main;\n`;

function transform(code: string, sfc = source, cwd = root) {
  const analysis = analyzeVueCsf(sfc, filename);
  return transformVueCsf({ code, filename, root, cwd, analysis }).code;
}

/** Reads a module with core's CSF parser. */
const read = (code: string) =>
  loadCsf(code, { fileName: filename, makeTitle: (title) => title ?? 'fallback' }).parse();

describe('transformVueCsf', () => {
  const code = transform(compile(source));

  it('turns the component into a CSF module, with its meta at module level', async () => {
    await expect(code).toMatchFileSnapshot(snapshot('module'));
  });

  it("produces a module core's CSF parser reads as a CSF factories file", () => {
    const csf = read(code);
    expect(csf._metaIsFactory).toBe(true);
    expect(csf._metaNodeIsSynthetic).toBeFalsy();
    expect(csf.meta).toMatchObject({
      title: 'Atoms/Button',
      tags: ['autodocs'],
      component: 'Button',
    });
    expect(csf._rawComponentPath).toBe('./Button.vue');
    expect(
      csf.indexInputs.map(({ exportName, name, tags }) => ({ exportName, name, tags }))
    ).toEqual([
      { exportName: 'Primary', name: 'Primary', tags: ['autodocs', 'a', 'b'] },
      { exportName: 'WithIcon', name: 'With icon', tags: ['autodocs'] },
      { exportName: 'Counter', name: 'Counter', tags: ['autodocs'] },
      { exportName: 'Guidelines', name: 'Guidelines', tags: ['autodocs'] },
      { exportName: 'PrimaryDisabled', name: 'Primary disabled', tags: ['autodocs', 'a', 'b'] },
    ]);
  });

  it("passes the Vitest addon's transform, which reads the meta's object literal", async () => {
    const result = await vitestTransform({
      code,
      fileName: filename,
      configDir: '/project/.storybook',
      stories: [{ directory: '../src', files: '**/*.stories.vue', titlePrefix: '' }],
      tagsFilter: { include: ['test'], exclude: [], skip: [] },
      previewLevelTags: [],
    });
    // The lines the Vitest addon changes or adds.
    const lines = code.split('\n');
    const changed = result.code.split('\n').filter((line) => !lines.includes(line));
    expect(changed.join('\n')).toMatchInlineSnapshot(`
      "import { test as _test, expect as _expect } from "vitest";
      import { testStory as _testStory, convertToFilePath } from "@storybook/addon-vitest/internal/test-utils";
        title: "Atoms/Button",
      const _isRunningFromThisFile = convertToFilePath(import.meta.url).includes(globalThis.__vitest_worker__.filepath ?? _expect.getState().testPath);
      if (_isRunningFromThisFile) {
        _test("Primary", _testStory({ exportName: "Primary", story: __vueCsf_story0, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--primary", componentPath: "./Button.vue", componentName: "Button" }));
        _test("With icon", _testStory({ exportName: "WithIcon", story: __vueCsf_story1, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--with-icon", componentPath: "./Button.vue", componentName: "Button" }));
        _test("Counter", _testStory({ exportName: "Counter", story: __vueCsf_story2, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--counter", componentPath: "./Button.vue", componentName: "Button" }));
        _test("Guidelines", _testStory({ exportName: "Guidelines", story: __vueCsf_story3, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--guidelines", componentPath: "./Button.vue", componentName: "Button" }));
        _test("Primary disabled", _testStory({ exportName: "PrimaryDisabled", story: __vueCsf_story4, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--primary-disabled", componentPath: "./Button.vue", componentName: "Button" }));"
    `);
  });

  it('removes the HMR code of the Vue plugin and keeps the handlers of the user', () => {
    const vueOutput = `import __vueCsf_preview from "virtual:vue-csf/test/preview";
import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
const __vueCsf_meta = __vueCsf_preview.meta({});
const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
const _sfc_main = { __name: "Button.stories", setup() {} };
if (import.meta.hot) import.meta.hot.accept('./tokens', onChange); useTokens();
import.meta.hot.accept('./tokens', onChange);
function later() { import.meta.hot.accept(() => {}); }
import.meta.hot.accept(() => { reload(); });
function _sfc_render() {}
_sfc_main.__hmrId = "0c961280";
typeof __VUE_HMR_RUNTIME__ !== "undefined" && __VUE_HMR_RUNTIME__.createRecord(_sfc_main.__hmrId, _sfc_main);
export const _rerender_only = true;
import.meta.hot.accept((mod) => {
  if (!mod) return;
  const { default: updated, _rerender_only } = mod;
  __VUE_HMR_RUNTIME__.reload(updated.__hmrId, updated);
});
import _export_sfc from "\\0plugin-vue:export-helper";
export default /*#__PURE__*/ _export_sfc(_sfc_main, [["render", _sfc_render]]);
`;
    const out = transform(vueOutput, simple('const { Story } = preview.meta({});'));
    expect(out).toMatchInlineSnapshot(`
      "import { readStories as __vueCsf_readStories } from "@storybook/addon-vue-csf/internal/runtime";
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({});
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
      const _sfc_main = { __name: "Button.stories", setup() {} };
      if (import.meta.hot) import.meta.hot.accept('./tokens', onChange); useTokens();
      import.meta.hot.accept('./tokens', onChange);
      function later() { import.meta.hot.accept(() => {}); }
      import.meta.hot.accept(() => { reload(); });
      function _sfc_render() {}
      _sfc_main.__hmrId = "0c961280";
      typeof __VUE_HMR_RUNTIME__ !== "undefined" && __VUE_HMR_RUNTIME__.createRecord(_sfc_main.__hmrId, _sfc_main);


      import _export_sfc from "\\0plugin-vue:export-helper";
      const __vueCsf_component = _export_sfc(_sfc_main, [["render", _sfc_render]]);

      const __vueCsf_info = {"filename":"Button.stories.vue","importPath":"./src/Button.stories.vue","stories":[{"exportName":"A","chain":["A"],"content":"A","render":"component","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["A"], name: "A", tags: [] });
      export { __vueCsf_story0 as A };
      export const __namedExportsOrder = ["A"];
      "
    `);
    expect(Object.keys(read(out)._stories)).toEqual(['A']);
  });

  it("gives the import path from Storybook's working directory, not from Vite's root", () => {
    const importPathFrom = (cwd: string) =>
      /"importPath":"([^"]*)"/.exec(transform(splitOutput, source, cwd))?.[1];
    expect(importPathFrom('/project')).toBe('./src/Button.stories.vue');
    expect(importPathFrom('/')).toBe('./project/src/Button.stories.vue');
    expect(importPathFrom('/project/app')).toBe('../src/Button.stories.vue');
  });

  it('gets the meta from the runtime when plugin-vue compiled the script into its own module', async () => {
    await expect(transform(splitOutput)).toMatchFileSnapshot(snapshot('split-script'));
  });

  it('compiles a file with a plain `<script>` next to `<script setup>`', () => {
    const sfc = `<script lang="ts">\nconst shared = { n: 1 };\nexport default { inheritAttrs: false };\n</script>\n${simple(
      'const { Story } = preview.meta({ component: Button, args: { label: String(shared.n) } });',
      '<Story name="A" /><Story name="B" :args="{ n: shared.n }" />'
    )}`;
    const out = transform(compile(sfc), sfc);
    expect(out).toMatchInlineSnapshot(`
      "import { readStories as __vueCsf_readStories } from "@storybook/addon-vue-csf/internal/runtime";
      import { defineComponent as _defineComponent } from 'vue'
      import { unref as _unref, createVNode as _createVNode, Fragment as _Fragment, openBlock as _openBlock, createElementBlock as _createElementBlock } from "vue"

      import preview from '#.storybook/preview';
      import Button from './Button.vue';


      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";

      const shared = { n: 1 };
      const __default__ = { inheritAttrs: false };

      const __vueCsf_meta = __vueCsf_preview.meta({ component: Button, args: { label: String(shared.n) } });
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");

      const __vueCsf_component = _defineComponent({
        ...__default__,
        __name: 'Button.stories',
        setup(__props) {


      return (_ctx: any,_cache: any) => {
        return (_openBlock(), _createElementBlock(_Fragment, null, [
          _createVNode(_unref(Story), { name: "A" }),
          _createVNode(_unref(Story), {
            name: "B",
            args: { n: shared.n }
          }, null, 8 /* PROPS */, ["args"])
        ], 64 /* STABLE_FRAGMENT */))
      }
      }

      })
      const __vueCsf_info = {"filename":"Button.stories.vue","importPath":"./src/Button.stories.vue","stories":[{"exportName":"A","chain":["A"],"content":"A","render":"component","slots":[]},{"exportName":"B","chain":["B"],"content":"B","render":"component","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["A"], name: "A", tags: [] });
      const __vueCsf_story1 = __vueCsf_meta.story({ ...__vueCsf_stories["B"], name: "B", tags: [] });
      export { __vueCsf_story0 as A, __vueCsf_story1 as B };
      export const __namedExportsOrder = ["A","B"];
      "
    `);
    expect(Object.keys(read(out)._stories)).toEqual(['A', 'B']);
  });

  it('leaves other `.meta()` calls in place', () => {
    const sfc = simple(
      `import { schema } from 'some-schema';\nconst described = schema.meta({ description: 'x' });\nconst { Story } = preview.meta({});\nfunction lookalike() { const { Story } = schema.meta({}); return Story; }`
    );
    const out = transform(compile(sfc), sfc);
    expect(out).toMatchInlineSnapshot(`
      "import { readStories as __vueCsf_readStories } from "@storybook/addon-vue-csf/internal/runtime";
      import { defineComponent as _defineComponent } from 'vue'
      import { unref as _unref, openBlock as _openBlock, createBlock as _createBlock } from "vue"

      import preview from '#.storybook/preview';
      import Button from './Button.vue';
      import { schema } from 'some-schema';

      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({});
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");

      const __vueCsf_component = _defineComponent({
        __name: 'Button.stories',
        setup(__props) {

      const described = schema.meta({ description: 'x' });

      function lookalike() { const { Story } = schema.meta({}); return Story; }

      return (_ctx: any,_cache: any) => {
        return (_openBlock(), _createBlock(_unref(Story), { name: "A" }))
      }
      }

      })
      const __vueCsf_info = {"filename":"Button.stories.vue","importPath":"./src/Button.stories.vue","stories":[{"exportName":"A","chain":["A"],"content":"A","render":"component","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["A"], name: "A", tags: [] });
      export { __vueCsf_story0 as A };
      export const __namedExportsOrder = ["A"];
      "
    `);
    expect(Object.keys(read(out)._stories)).toEqual(['A']);
  });

  it('passes what each story renders, resolved along `extend`', () => {
    const sfc = simple(
      'const { Story } = preview.meta({});',
      '<Story name="A" as-child>x</Story><Story name="B" extend="A" :as-child="false" />'
    );
    const out = transform(compile(sfc), sfc);
    const start = out.indexOf('const __vueCsf_info = ');
    expect(out.slice(start, out.indexOf('\n', start))).toMatchInlineSnapshot(
      `"const __vueCsf_info = {"filename":"Button.stories.vue","importPath":"./src/Button.stories.vue","stories":[{"exportName":"A","chain":["A"],"content":"A","render":"asChild","slots":[]},{"exportName":"B","chain":["B","A"],"content":"A","render":"slots","slots":["default"]}]};"`
    );
  });

  it('exports stories with non-ASCII names that core reads', () => {
    const sfc = simple(
      'const { Story } = preview.meta({});',
      '<Story name="Größe" /><Story name="ボタン" />'
    );
    const out = transform(compile(sfc), sfc);
    const csf = read(out);
    expect(csf.indexInputs.map(({ exportName, name }) => [exportName, name])).toEqual([
      ['Größe', 'Größe'],
      ['ボタン', 'ボタン'],
    ]);
  });
});
