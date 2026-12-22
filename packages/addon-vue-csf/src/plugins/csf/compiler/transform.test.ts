import { loadCsf, vitestTransform } from 'storybook/internal/csf-tools';
import { compileScript, parse } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vite-plus/test';

import { analyzeVueCsf } from '../../../compiler-shared/analyze/index.ts';
import {
  compile,
  expectBefore,
  filename,
  key,
  moved,
  proxy,
  root,
  runtime,
  simple,
  source,
} from '../../__test__/compile.ts';
import { transformVueCsf } from './transform.ts';

/** What it emits in development: `_export_sfc` as the default export, plus HMR. */
const devOutput = `import { defineComponent as _defineComponent } from "vue";
import preview from "#.storybook/preview";
import Button from "./Button.vue";
import __vueCsf_preview from "${proxy}";
import { storyComponents as __vueCsf_storyComponents } from "${runtime}";
const __vueCsf_meta = __vueCsf_preview.meta({ component: Button });
const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
const _sfc_main = /*@__PURE__*/ _defineComponent({
  __name: "Button.stories",
  setup(__props, { expose: __expose }) {
    __expose();
    const __returned__ = { __vueCsf_meta, Story, Button };
    return __returned__;
  }
});
function _sfc_render() {}
_sfc_main.__hmrId = "0c961280";
typeof __VUE_HMR_RUNTIME__ !== "undefined" && __VUE_HMR_RUNTIME__.createRecord(_sfc_main.__hmrId, _sfc_main);
import.meta.hot.accept((mod) => {
  if (!mod) return;
  const { default: updated } = mod;
  __VUE_HMR_RUNTIME__.reload(updated.__hmrId, updated);
});
import _export_sfc from "\\0plugin-vue:export-helper";
export default /*#__PURE__*/ _export_sfc(_sfc_main, [["render", _sfc_render]]);
`;

/** The main module plugin-vue emits in a build when it compiles the script into its own module. */
const splitOutput = `import _sfc_main from "${filename}?vue&type=script&setup=true&lang.ts";\nexport * from "${filename}?vue&type=script&setup=true&lang.ts";\nexport default _sfc_main;\n`;

function transform(code: string, sfc = source) {
  return transformVueCsf({ code, filename, root, analysis: analyzeVueCsf(sfc, filename) }).code;
}

describe('transformVueCsf', () => {
  const code = transform(compile(source));

  it('keeps the meta call at module level, outside of setup()', () => {
    const setup = code.slice(code.indexOf('setup('));
    expectBefore(code, 'const __vueCsf_meta = __vueCsf_preview.meta({', 'setup(');
    expect(setup).not.toContain('.meta(');
    expect(code).not.toMatch(/(?<!__vueCsf_)preview\.meta\(/);
  });

  it('emits one story per <Story>, read by readStories', () => {
    const appendix = code.slice(code.indexOf('const __vueCsf_info = '));
    expect(appendix).toMatchInlineSnapshot(`
      "const __vueCsf_info = {"filename":"Button.stories.vue","stories":[{"exportName":"Primary","chain":["Primary"],"content":"Primary","render":"fileTemplate","slots":[]},{"exportName":"WithIcon","chain":["WithIcon"],"content":"WithIcon","render":"slots","slots":["default","badge"]},{"exportName":"Counter","chain":["Counter"],"content":"Counter","render":"template","slots":[]},{"exportName":"Guidelines","chain":["Guidelines"],"content":"Guidelines","render":"asChild","slots":[]},{"exportName":"PrimaryDisabled","chain":["PrimaryDisabled","Primary"],"content":"PrimaryDisabled","render":"fileTemplate","slots":[]}]};
      const __vueCsf_stories = await __vueCsf_readStories(__vueCsf_component, __vueCsf_info, __vueCsf_meta);
      const __vueCsf_story0 = __vueCsf_meta.story({ ...__vueCsf_stories["Primary"], name: "Primary", tags: ["a","b"] });
      const __vueCsf_story1 = __vueCsf_meta.story({ ...__vueCsf_stories["WithIcon"], name: "With icon", tags: [] });
      const __vueCsf_story2 = __vueCsf_meta.story({ ...__vueCsf_stories["Counter"], name: "Counter", tags: [] });
      const __vueCsf_story3 = __vueCsf_meta.story({ ...__vueCsf_stories["Guidelines"], name: "Guidelines", tags: [] });
      const __vueCsf_story4 = __vueCsf_story0.extend({ ...__vueCsf_stories["PrimaryDisabled"], name: "Primary disabled", tags: [] });
      export { __vueCsf_story0 as Primary, __vueCsf_story1 as WithIcon, __vueCsf_story2 as Counter, __vueCsf_story3 as Guidelines, __vueCsf_story4 as PrimaryDisabled };
      export const __namedExportsOrder = ["Primary","WithIcon","Counter","Guidelines","PrimaryDisabled"];
      "
    `);
  });

  it('replaces the default export and imports the runtime', () => {
    expect(code).not.toMatch(/export default/);
    expect(code).toContain('const __vueCsf_component = ');
    expect(code.split('\n')[0]).toBe(
      `import { readStories as __vueCsf_readStories } from "${runtime}";`
    );
    expect(code).toContain(`import __vueCsf_preview from "${proxy}";`);
  });

  it("produces a module core's CSF parser reads as a CSF factories file", () => {
    const csf = loadCsf(code, {
      fileName: filename,
      makeTitle: (title) => title ?? 'fallback',
    }).parse();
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
    expect(result.code).toContain('const __vueCsf_meta = __vueCsf_preview.meta({');
    expect(result.code).not.toContain('metaInput');
    expect(result.code).toContain(
      '_test("Primary disabled", _testStory({ exportName: "PrimaryDisabled", story: __vueCsf_story4, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--primary-disabled"'
    );
  });

  it('compiles the development output (separate render function) too', () => {
    const dev = transform(compile(source, false));
    expectBefore(dev, 'const __vueCsf_meta = __vueCsf_preview.meta({', 'setup(');
    const csf = loadCsf(dev, { fileName: filename, makeTitle: (title) => title ?? '' }).parse();
    expect(csf.meta).toMatchObject({ title: 'Atoms/Button', component: 'Button' });
    expect(Object.keys(csf._stories)).toHaveLength(5);
  });

  it('handles the development output: `_export_sfc` default export and HMR handler', () => {
    const sfc = simple('const { Story } = preview.meta({ component: Button });');
    const dev = transform(devOutput, sfc);
    expect(dev).toContain('const __vueCsf_component = _export_sfc(_sfc_main');
    expect(dev).not.toContain('import.meta.hot.accept');
    expect(dev).not.toContain('__VUE_HMR_RUNTIME__.reload');
    expect(dev).toContain('__VUE_HMR_RUNTIME__.createRecord');
    expect(() => loadCsf(dev, { fileName: filename, makeTitle: () => 'A' }).parse()).not.toThrow();
  });

  it('keeps the HMR handlers of the user', () => {
    const sfc = simple('const { Story } = preview.meta({ component: Button });');
    const own = [
      "if (import.meta.hot) import.meta.hot.accept('./tokens', onChange); useTokens();",
      "import.meta.hot.accept('./tokens', onChange);",
      'function later() { import.meta.hot.accept(() => {}); }',
      'import.meta.hot.accept(() => { reload(); });',
    ];
    const dev = transform(
      devOutput.replace('function _sfc_render', `${own.join('\n')}\nfunction _sfc_render`),
      sfc
    );
    for (const statement of own) expect(dev).toContain(statement);
    expect(dev).not.toContain('__VUE_HMR_RUNTIME__.reload');
  });

  it('gets the meta from the runtime when plugin-vue compiled the script into its own module', () => {
    const out = transform(splitOutput);
    expect(out).not.toMatch(/export \*/);
    expect(out).toContain(
      `import _sfc_main from "${filename}?vue&type=script&setup=true&lang.ts";`
    );
    expect(out.split('\n')[0]).toBe(
      `import { readStories as __vueCsf_readStories, metaOf as __vueCsf_metaOf } from "${runtime}";`
    );
    expect(out).toContain(`const __vueCsf_meta = __vueCsf_metaOf(${key}, "Button.stories.vue");`);
    expect(out).toContain('const __vueCsf_component = _sfc_main;');
    expect(out).toContain('const __vueCsf_story0 = __vueCsf_meta.story(');
    // The script module, compiled from the moved file, holds the meta call at module level.
    const { descriptor } = parse(moved(source).code, { filename });
    const script = compileScript(descriptor, { id: 'abc', inlineTemplate: true }).content;
    expectBefore(script, '__vueCsf_storyComponents(__vueCsf_meta, ', 'setup(');
  });

  it('compiles a JavaScript stories file', () => {
    const js = simple(
      "const { Story } = preview.meta({ component: Button, tags: ['js'] });",
      `<Story name="A" :args="{ label: 'x' }" />`,
      ''
    );
    const out = transform(compile(js), js);
    const csf = loadCsf(out, { fileName: filename, makeTitle: () => 'T' }).parse();
    expect(csf.meta).toMatchObject({ tags: ['js'], component: 'Button' });
    expect(Object.keys(csf._stories)).toEqual(['A']);
  });

  it('compiles a file with a plain `<script>` next to `<script setup>`', () => {
    const both = `<script lang="ts">\nconst shared = { n: 1 };\nexport default { inheritAttrs: false };\n</script>\n${simple(
      'const { Story } = preview.meta({ component: Button, args: { label: String(shared.n) } });',
      '<Story name="A" /><Story name="B" :args="{ n: shared.n }" />'
    )}`;
    const out = transform(compile(both), both);
    expectBefore(out, 'const shared = { n: 1 }', 'const __vueCsf_meta = __vueCsf_preview.meta(');
    const csf = loadCsf(out, { fileName: filename, makeTitle: () => 'T' }).parse();
    expect(Object.keys(csf._stories)).toEqual(['A', 'B']);
    expect(csf._metaIsFactory).toBe(true);
  });

  it("removes plugin-vue's `_rerender_only` flag", () => {
    const sfc = simple('const { Story } = preview.meta({ component: Button });');
    const dev = transform(`${devOutput}export const _rerender_only = true;\n`, sfc);
    expect(dev).not.toContain('_rerender_only');
    const csf = loadCsf(dev, { fileName: filename, makeTitle: () => 'T' }).parse();
    expect(Object.keys(csf._stories)).toEqual(['A']);
  });

  it('leaves other `.meta()` calls in place', () => {
    const sfc = simple(
      `import { schema } from 'some-schema';\nconst described = schema.meta({ description: 'x' });\nconst { Story } = preview.meta({});\nfunction lookalike() { const { Story } = schema.meta({}); return Story; }`
    );
    const out = transform(compile(sfc), sfc);
    expect(out.match(/__vueCsf_preview\.meta\(/g)).toHaveLength(1);
    expect(out).toContain('const described = schema.meta(');
    expect(out).toContain('const { Story } = schema.meta({})');
    const csf = loadCsf(out, { fileName: filename, makeTitle: () => 'T' }).parse();
    expect(Object.keys(csf._stories)).toEqual(['A']);
  });

  it('passes what each story renders, resolved along `extend`', () => {
    const sfc = simple(
      'const { Story } = preview.meta({});',
      '<Story name="A" as-child>x</Story><Story name="B" extend="A" :as-child="false" />'
    );
    const out = transform(compile(sfc), sfc);
    const start = out.indexOf('const __vueCsf_info = ');
    expect(out.slice(start, out.indexOf('\n', start))).toMatchInlineSnapshot(
      `"const __vueCsf_info = {"filename":"Button.stories.vue","stories":[{"exportName":"A","chain":["A"],"content":"A","render":"asChild","slots":[]},{"exportName":"B","chain":["B","A"],"content":"A","render":"slots","slots":["default"]}]};"`
    );
  });

  it('exports stories with non-ASCII names that core reads', () => {
    const sfc = simple(
      'const { Story } = preview.meta({});',
      '<Story name="Größe" /><Story name="ボタン" />'
    );
    const out = transform(compile(sfc), sfc);
    const csf = loadCsf(out, { fileName: filename, makeTitle: () => 'T' }).parse();
    expect(csf.indexInputs.map(({ exportName, name }) => [exportName, name])).toEqual([
      ['Größe', 'Größe'],
      ['ボタン', 'ボタン'],
    ]);
  });
});
