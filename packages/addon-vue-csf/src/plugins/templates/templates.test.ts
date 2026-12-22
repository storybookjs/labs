import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { join } from 'pathe';
import { describe, expect, it, vi } from 'vite-plus/test';

import { compile as compileSfc, simple } from '../__test__/compile.ts';
import { handler } from '../__test__/helpers.ts';
import { vueCsfUnplugin } from '../index.ts';
import { TEMPLATES_PLUGIN_NAME } from '../shared/names.ts';
import type { VueCsfTemplateCompilationOptions } from '../shared/context.ts';
import { compileTemplates } from './compiler/compile-templates.ts';

const filename = '/project/src/Button.stories.ts';
const compile = (code: string) => compileTemplates({ code, filename })?.code;

describe('compileTemplates', () => {
  it('replaces the template of a decorator with a render function', () => {
    const output = compile(
      `export default {
  component: Button,
  decorators: [() => ({ template: '<div class="frame"><story /></div>' })],
};
`
    );
    expect(output).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default {
        component: Button,
        decorators: [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      const _hoisted_1 = { class: "frame" }

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("div", _hoisted_1, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) })],
      };
      "
    `);
  });

  it('compiles the template of the render of a story', () => {
    expect(compile(`export const Primary = { render: (args) => ({ template: '<Button />' }) };`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Primary = { render: (args) => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) };"
    `);
  });

  it('compiles the template of the render of the meta', () => {
    expect(
      compile(`const meta = { render: () => ({ template: '<Button />' }) };
export default meta;`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const meta = { render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) };
      export default meta;"
    `);
  });

  it('compiles the template of a render method', () => {
    expect(
      compile(`export default {
  render(args) {
    return { template: '<Button />' };
  },
};`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default {
        render(args) {
          return { render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) };
        },
      };"
    `);
  });

  it('compiles the template of a typed meta', () => {
    expect(
      compile(
        `export default { render: () => ({ template: '<Button />' }) as Component } satisfies Meta;`
      )
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default { render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) as Component } satisfies Meta;"
    `);
  });

  it('compiles the template of a decorator of a story', () => {
    expect(compile(`export const Primary = { decorators: [() => ({ template: '<story />' })] };`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Primary = { decorators: [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) })] };"
    `);
  });

  it('compiles the template of a decorator declared in the module', () => {
    expect(
      compile(`const withFrame = () => ({ template: '<story />' });
export default { decorators: [withFrame] };`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const withFrame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) });
      export default { decorators: [withFrame] };"
    `);
  });

  it('compiles the template of a decorator of the preview', () => {
    expect(compile(`export const decorators = [() => ({ template: '<story />' })];`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const decorators = [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) })];"
    `);
  });

  it('compiles the template of a decorator of definePreview', () => {
    expect(
      compile(`export default definePreview({ decorators: [() => ({ template: '<story />' })] });`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default definePreview({ decorators: [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) })] });"
    `);
  });

  it('compiles the template of the render of preview.meta', () => {
    expect(compile(`const meta = preview.meta({ render: () => ({ template: '<Button />' }) });`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const meta = preview.meta({ render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) });"
    `);
  });

  it('compiles the template of the render of meta.story', () => {
    expect(
      compile(`export const Primary = meta.story({ render: () => ({ template: '<Button />' }) });`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Primary = meta.story({ render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) });"
    `);
  });

  it('compiles the template of the render of an extended story', () => {
    expect(
      compile(
        `export const Small = Primary.extend({ render: () => ({ template: '<Button />' }) });`
      )
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Small = Primary.extend({ render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) });"
    `);
  });

  it('compiles the template of a story function', () => {
    expect(
      compile(`export default {};
export const Primary = () => ({ template: '<Button />' });`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default {};
      export const Primary = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) });"
    `);
  });

  it('compiles the template of a bound story function', () => {
    expect(
      compile(`const Template = (args) => ({ template: '<Button />' });
export default {};
export const Primary = Template.bind({});`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const Template = (args) => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) });
      export default {};
      export const Primary = Template.bind({});"
    `);
  });

  it('compiles the template of a decorator assigned to a story', () => {
    expect(compile(`Primary.decorators = [() => ({ template: '<story />' })];`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      Primary.decorators = [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) })];"
    `);
  });

  it('compiles the template of a template literal', () => {
    expect(compile(`export default { render: () => ({ template: \`<Button />\` }) };`))
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default { render: () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) };"
    `);
  });

  it('compiles the decorators of a `<Story>` in a compiled stories file', () => {
    const sfc = simple(
      `const { Story } = preview.meta({ component: Button });
const frame = () => ({ template: '<section><story /></section>' });`,
      `<Story name="A" :decorators="[frame, () => ({ template: '<div><story /></div>' })]" />`
    );
    expect(
      compileTemplates({ code: compileSfc(sfc), filename: '/project/src/Button.stories.vue' })?.code
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      import { defineComponent as _defineComponent } from 'vue'
      import { unref as _unref, openBlock as _openBlock, createBlock as _createBlock } from "vue"

      import preview from '#.storybook/preview';
      import Button from './Button.vue';


      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({ component: Button });
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");

      export default /*@__PURE__*/_defineComponent({
        __name: 'Button.stories',
        setup(__props) {

      const frame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("section", null, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) });

      return (_ctx: any,_cache: any) => {
        return (_openBlock(), _createBlock(_unref(Story), {
          name: "A",
          decorators: [frame, () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("div", null, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) })]
        }, null, 8 /* PROPS */, ["decorators"]))
      }
      }

      })"
    `);
  });

  it('compiles the decorators of a `<Story>` in a stories file compiled for development', () => {
    expect(
      compile(`const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
const _sfc_main = _defineComponent({
  setup(__props) {
    const frame = () => ({ template: '<story />' });
    const __returned__ = { Story, frame };
    return __returned__;
  },
});
function _sfc_render(_ctx, _cache, $props, $setup) {
  return _createVNode($setup["Story"], { name: "A", decorators: [$setup.frame] });
}`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
      const _sfc_main = _defineComponent({
        setup(__props) {
          const frame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) });
          const __returned__ = { Story, frame };
          return __returned__;
        },
      });
      function _sfc_render(_ctx, _cache, $props, $setup) {
        return _createVNode($setup["Story"], { name: "A", decorators: [$setup.frame] });
      }"
    `);
  });

  it('compiles both decorators of a conditional on a `<Story>` compiled for development', () => {
    expect(
      compile(`const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
const _sfc_main = _defineComponent({
  setup(__props) {
    const light = () => ({ template: '<b><story /></b>' });
    const dark = () => ({ template: '<i><story /></i>' });
    const __returned__ = { Story, light, dark };
    return __returned__;
  },
});
function _sfc_render(_ctx, _cache, $props, $setup) {
  return _createVNode($setup["Story"], { decorators: [$setup.isDark ? $setup.dark : $setup.light] });
}`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "key");
      const _sfc_main = _defineComponent({
        setup(__props) {
          const light = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("b", null, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) });
          const dark = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("i", null, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) });
          const __returned__ = { Story, light, dark };
          return __returned__;
        },
      });
      function _sfc_render(_ctx, _cache, $props, $setup) {
        return _createVNode($setup["Story"], { decorators: [$setup.isDark ? $setup.dark : $setup.light] });
      }"
    `);
  });

  it('compiles the template of a component made with defineComponent', () => {
    expect(
      compile(
        `export const Primary = { render: (args) => defineComponent({ template: '<Button />' }) };`
      )
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Primary = { render: (args) => defineComponent({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_Button = _resolveComponent("Button")

        return (_openBlock(), _createBlock(_component_Button))
      }
      })(__vueCsf_vue) }) };"
    `);
  });

  it('compiles both components of a conditional', () => {
    expect(
      compile(
        `export const Primary = { render: (args) => (args.on ? { template: '<b />' } : { template: '<i />' }) };`
      )
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const Primary = { render: (args) => (args.on ? { render: ((Vue) => {
      const { openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        return (_openBlock(), _createElementBlock("b"))
      }
      })(__vueCsf_vue) } : { render: ((Vue) => {
      const { openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        return (_openBlock(), _createElementBlock("i"))
      }
      })(__vueCsf_vue) }) };"
    `);
  });

  it('compiles the annotations and decorators spread from a local object', () => {
    expect(
      compile(`const shared = { decorators: [() => ({ template: '<story />' })] };
const framed = [() => ({ template: '<div><story /></div>' })];
export const Primary = meta.story({ ...shared });
export const Secondary = meta.story({ decorators: [...framed] });`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      const shared = { decorators: [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) })] };
      const framed = [() => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createElementBlock("div", null, [
          _createVNode(_component_story)
        ]))
      }
      })(__vueCsf_vue) })];
      export const Primary = meta.story({ ...shared });
      export const Secondary = meta.story({ decorators: [...framed] });"
    `);
  });

  it('compiles a template typed with as', () => {
    expect(compile(`export default { render: () => ({ template: '<Button />' as string }) };`))
      .toMatchInlineSnapshot(`
        "import * as __vueCsf_vue from 'vue';
        export default { render: () => ({ render: ((Vue) => {
        const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

        return function render(_ctx, _cache) {
          const _component_Button = _resolveComponent("Button")

          return (_openBlock(), _createBlock(_component_Button))
        }
        })(__vueCsf_vue) }) };"
      `);
  });

  it('keeps the other options of the component', () => {
    expect(
      compile(`export default {
  decorators: [
    (story, { args }) => ({
      components: { Frame },
      setup: () => ({ args }),
      template: '<Frame :title="args.title"><story /></Frame>',
    }),
  ],
};`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default {
        decorators: [
          (story, { args }) => ({
            components: { Frame },
            setup: () => ({ args }),
            render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")
        const _component_Frame = _resolveComponent("Frame")

        return (_openBlock(), _createBlock(_component_Frame, {
          title: _ctx.args.title
        }, {
          default: _withCtx(() => [
            _createVNode(_component_story)
          ]),
          _: 1 /* STABLE */
        }, 8 /* PROPS */, ["title"]))
      }
      })(__vueCsf_vue),
          }),
        ],
      };"
    `);
  });

  it('compiles the template of a component registered in another one', () => {
    expect(
      compile(`export default {
  decorators: [
    () => ({
      components: { Frame: { template: '<section><slot /></section>' } },
      template: '<Frame><story /></Frame>',
    }),
  ],
};`)
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export default {
        decorators: [
          () => ({
            components: { Frame: { render: ((Vue) => {
      const { renderSlot: _renderSlot, openBlock: _openBlock, createElementBlock: _createElementBlock } = Vue

      return function render(_ctx, _cache) {
        return (_openBlock(), _createElementBlock("section", null, [
          _renderSlot(_ctx.$slots, "default")
        ]))
      }
      })(__vueCsf_vue) } },
            render: ((Vue) => {
      const { resolveComponent: _resolveComponent, createVNode: _createVNode, withCtx: _withCtx, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")
        const _component_Frame = _resolveComponent("Frame")

        return (_openBlock(), _createBlock(_component_Frame, null, {
          default: _withCtx(() => [
            _createVNode(_component_story)
          ]),
          _: 1 /* STABLE */
        }))
      }
      })(__vueCsf_vue),
          }),
        ],
      };"
    `);
  });

  it.each([
    [
      'a template built at runtime',
      'export default { render: () => ({ template: `<div class="${theme}" />` }) };',
    ],
    [
      'a component that has a render function',
      `export default { render: () => ({ render: () => h('div'), template: '<Button />' }) };`,
    ],
    [
      'a component that has a render method',
      `export default { render: () => ({ render() { return h('div'); }, template: '<Button />' }) };`,
    ],
    ['an arg named template', `export const Primary = { args: { template: '<b>Bold</b>' } };`],
    [
      'a function that is not a story',
      `export const email = () => ({ template: '<p>Welcome</p>' });`,
    ],
    [
      'the props of another component',
      `const { Story } = __vueCsf_storyComponents(meta, "key");
_createVNode(_unref(Frame), { decorators: [() => ({ template: '<story />' })] });`,
    ],
    [
      'the render of a <Story>, which the runtime replaces',
      `const { Story } = __vueCsf_storyComponents(meta, "key");
_createVNode(_unref(Story), { render: () => ({ template: '<Button />' }) });`,
    ],
    [
      'a function shadowed by a parameter',
      `const frame = () => ({ template: '<story />' });
export const story = (frame) => meta.story({ decorators: [frame] });`,
    ],
    [
      'a loop variable named like a decorator',
      `const frame = () => ({ template: '<story />' });
for (const frame of frames) meta.story({ decorators: [frame] });`,
    ],
    [
      'cyclic spreads',
      `const a = { ...b, decorators: [...c] };
const b = { ...a };
const c = [...d];
const d = [...c];
meta.story(a);`,
    ],
    ['a module Babel cannot parse', `export default { template: '<b />' `],
    [
      'a function no annotation uses',
      `const email = () => ({ template: '<p>Welcome</p>' });\nexport default { component: Button };`,
    ],
  ])('leaves %s as written', (_, source) => {
    expect(compile(source)).toBeUndefined();
  });

  it("compiles the template of every function's component with `components: 'returned'`", () => {
    expect(
      compileTemplates({
        code: `export const withFrame = () => ({ template: '<story />' });`,
        filename,
        components: 'returned',
      })?.code
    ).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const withFrame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) });"
    `);
  });

  it('throws with the file and the template when Vue cannot compile it', () => {
    expect(() =>
      compile(`export default { decorators: [() => ({ template: '<div><story />' })] };`)
    ).toThrowErrorMatchingInlineSnapshot(`
      [SB_ADDON_VUE-CSF_0001 (VueCsfError): [@storybook/addon-vue-csf] /project/src/Button.stories.ts: could not compile a template: Element is missing end tag.
      <div><story />]
    `);
  });
});

describe('the templates plugin', () => {
  const plugin = (
    templateCompilation?: VueCsfTemplateCompilationOptions,
    root = '/project',
    logger: { warn: (message: string) => void } = { warn: () => {} }
  ) => {
    const found = [vueCsfUnplugin.vite({ runtimeCompiler: false, templateCompilation })]
      .flat()
      .find(({ name }) => name === TEMPLATES_PLUGIN_NAME)!;
    handler(found.configResolved).call({}, { root, logger });
    return found;
  };
  const transform = (
    id: string,
    templateCompilation?: VueCsfTemplateCompilationOptions,
    code = `export const withFrame = () => ({ template: '<story />' });`
  ) =>
    handler(plugin(templateCompilation).transform).call({}, code, id) as
      | { code: string }
      | undefined;

  it('compiles every component of an included file', () => {
    const include = ['.storybook/decorators.ts'];
    expect(transform('/project/.storybook/decorators.ts')).toBeUndefined();
    expect(transform('/project/.storybook/decorators.ts', { include })?.code)
      .toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const withFrame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) });"
    `);
  });

  it('compiles an included package and keeps it out of the pre-bundling', () => {
    const id = '/project/node_modules/vue-frame-addon/dist/index.js';
    const include = ['vue-frame-addon', '.storybook/decorators.ts'];
    expect(transform(id)).toBeUndefined();
    expect(transform(id, { include })?.code).toMatchInlineSnapshot(`
      "import * as __vueCsf_vue from 'vue';
      export const withFrame = () => ({ render: ((Vue) => {
      const { resolveComponent: _resolveComponent, openBlock: _openBlock, createBlock: _createBlock } = Vue

      return function render(_ctx, _cache) {
        const _component_story = _resolveComponent("story")

        return (_openBlock(), _createBlock(_component_story))
      }
      })(__vueCsf_vue) });"
    `);
    expect((plugin({ include }).config as () => unknown)()).toEqual({
      optimizeDeps: { exclude: ['vue-frame-addon'] },
    });
  });

  it.each([
    ['a file whose path contains a package name', '/project/vue-frame-addon/src/frame.ts'],
    [
      'a file of a package whose name starts with it',
      '/project/node_modules/vue-frame-addon-x/index.js',
    ],
    ['a file whose path ends with an included file', '/project/other/.storybook/decorators.ts'],
  ])('does not include %s', (_, id) => {
    const include = ['vue-frame-addon', '.storybook/decorators.ts'];
    expect(transform(id, { include })).toBeUndefined();
  });

  it('warns once for a template it cannot compile', () => {
    const warn = vi.fn<(message: string) => void>();
    const transformer = handler(plugin().transform);
    const code = `export default { decorators: [() => ({ template: \`<div class="\${theme}"><story /></div>\` })] };`;
    transformer.call({ warn }, code, '/project/src/Button.stories.ts');
    transformer.call({ warn }, code, '/project/src/Button.stories.ts');
    expect(warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "a \`template\` that is not a static string was not compiled, so its component renders nothing without Vue's runtime compiler (\`runtimeCompiler: false\`): use a static string or a render function.
        template: \`<div class="\${theme}"><story /></div>\`",
        ],
      ]
    `);
  });

  it('includes the folders and installed packages it finds from the root, and warns for the others', () => {
    const root = mkdtempSync(join(tmpdir(), 'vue-csf-templates-'));
    mkdirSync(join(root, 'src/decorators'), { recursive: true });
    mkdirSync(join(root, 'node_modules/chart.js'), { recursive: true });
    const include = ['src/decorators', 'chart.js', 'missing-package', 'missing/file.ts'];
    const logger = { warn: vi.fn<(message: string) => void>() };
    const transformer = handler(plugin({ include }, root, logger).transform);
    const compiled = (id: string) =>
      transformer.call({}, `export const withFrame = () => ({ template: '<story />' });`, id) !==
      undefined;

    expect(compiled(join(root, 'src/decorators/frame.ts'))).toBe(true);
    expect(compiled(join(root, 'node_modules/chart.js/dist/chart.js'))).toBe(true);
    expect(compiled(join(root, 'src/decorators.ts'))).toBe(false);
    expect(logger.warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "[storybook:vue-csf:templates] \`templateCompilation.include\` lists "missing-package", which is neither a file, a folder nor an installed package.",
        ],
        [
          "[storybook:vue-csf:templates] \`templateCompilation.include\` lists "missing/file.ts", which is neither a file, a folder nor an installed package.",
        ],
      ]
    `);
  });

  it('warns and leaves a template Vue cannot compile in an included file', () => {
    const warn = vi.fn<(message: string) => void>();
    const include = ['vue-frame-addon'];
    const code = `export const email = () => ({ subject: 'Hi', template: 'Hello {{ name' });
export const dynamic = () => ({ template: name });`;
    const result = handler(plugin({ include }).transform).call(
      { warn },
      code,
      '/project/node_modules/vue-frame-addon/index.js'
    );
    expect(result).toBeUndefined();
    expect(warn.mock.calls).toMatchInlineSnapshot(`
      [
        [
          "a \`template\` was left as written: Interpolation end sign was not found.
        template: 'Hello {{ name'",
        ],
      ]
    `);
  });

  it('is not added with `templateCompilation: false`', () => {
    const plugins = [
      vueCsfUnplugin.vite({ runtimeCompiler: false, templateCompilation: false }),
    ].flat();
    expect(plugins.map(({ name }) => name)).toMatchInlineSnapshot(`
      [
        "storybook:vue-csf:meta",
        "storybook:vue-csf:modules",
        "storybook:vue-csf",
      ]
    `);
  });
});
