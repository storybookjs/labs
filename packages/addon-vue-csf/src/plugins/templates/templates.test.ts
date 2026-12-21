import { describe, expect, it } from 'vite-plus/test';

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
  const plugin = (templateCompilation?: VueCsfTemplateCompilationOptions) =>
    [vueCsfUnplugin.vite({ runtimeCompiler: false, templateCompilation })]
      .flat()
      .find(({ name }) => name === TEMPLATES_PLUGIN_NAME)!;
  const transform = (id: string, templateCompilation?: VueCsfTemplateCompilationOptions) =>
    handler(plugin(templateCompilation).transform).call(
      {},
      `export const withFrame = () => ({ template: '<story />' });`,
      id
    ) as { code: string } | undefined;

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

  it('is not added with `templateCompilation: false`', () => {
    const plugins = [
      vueCsfUnplugin.vite({ runtimeCompiler: false, templateCompilation: false }),
    ].flat();
    expect(plugins.map(({ name }) => name)).not.toContain(TEMPLATES_PLUGIN_NAME);
  });
});
