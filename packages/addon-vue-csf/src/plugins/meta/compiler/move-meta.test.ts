import { compileScript, parse } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vite-plus/test';

import { filename, moved, simple, source, sourceLineOf } from '../../__test__/compile.ts';

describe('moveVueCsfMeta', () => {
  it('moves the meta statement into a new plain `<script>` with the same `lang`', () => {
    expect(moved(source).code).toMatchInlineSnapshot(`
      "<script lang="ts">
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({
        title: 'Atoms/Button',
        component: Button,
        args: { label: 'Button' },
        tags: ['autodocs'],
      });
      const { Story, Template: T } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");
      </script>
      <script setup lang="ts">
      import { ref } from 'vue';
      import preview from '#.storybook/preview';
      import Button from './Button.vue';



      const count = ref(0);
      </script>

      <template>
        <T v-slot="{ args }"><Button v-bind="args" /></T>

        <Story name="Primary" :args="{ variant: 'primary' }" :tags="['a', 'b']" />

        <!-- children are forwarded to the component's slots -->
        <Story name="With icon" :args="{ variant: 'primary' }">
          <i>*</i> Star
          <template #badge="{ value }">{{ value }}</template>
        </Story>

        <Story name="Counter">
          <template #template="{ args }">
            <Button v-bind="args" @click="count++">Clicked {{ count }}</Button>
          </template>
        </Story>

        <story export-name="Guidelines" as-child>
          <p>Use one primary button per view.</p>
        </story>

        <Story name="Primary disabled" extend="Primary" :args="{ disabled: true }" />
      </template>
      "
    `);
  });

  it('appends the meta statement to an existing plain `<script>`, after its code', () => {
    const sfc = `<script lang="ts">\nconst shared = { n: 1 };\nexport default { inheritAttrs: false };\n</script>\n${simple('const { Story } = preview.meta({ component: Button, args: { n: shared.n } });')}`;
    expect(moved(sfc).code).toMatchInlineSnapshot(`
      "<script lang="ts">
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";

      const shared = { n: 1 };
      export default { inheritAttrs: false };

      const __vueCsf_meta = __vueCsf_preview.meta({ component: Button, args: { n: shared.n } });
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");
      </script>
      <script setup lang="ts">
      import preview from '#.storybook/preview';
      import Button from './Button.vue';

      </script>
      <template><Story name="A" /></template>"
    `);
  });

  it('keeps a `.type<…>()` chain and a TypeScript wrapper', () => {
    const sfc = simple(
      'const { Story } = preview.type<{ args: { a: 1 } }>().meta({}) satisfies object;'
    );
    expect(moved(sfc).code).toMatchInlineSnapshot(`
      "<script lang="ts">
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.type<{ args: { a: 1 } }>().meta({}) satisfies object;
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");
      </script>
      <script setup lang="ts">
      import preview from '#.storybook/preview';
      import Button from './Button.vue';

      </script>
      <template><Story name="A" /></template>"
    `);
  });

  it('adds a plain `<script>` without `lang` to a JavaScript stories file', () => {
    const sfc = simple('const { Story } = preview.meta({});', undefined, '');
    expect(moved(sfc).code).toMatchInlineSnapshot(`
      "<script>
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({});
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");
      </script>
      <script setup>
      import preview from '#.storybook/preview';
      import Button from './Button.vue';

      </script>
      <template><Story name="A" /></template>"
    `);
  });

  it('adds the plain `<script>` at the start of the file, whatever the `<script setup>` tag holds', () => {
    const sfc = `<template><Story name="A" /></template>\n<script data-x="<script" setup lang="ts">\nimport preview from '#.storybook/preview';\nconst { Story } = preview.meta({});\n</script>\n`;
    const { code } = moved(sfc);
    expect(code).toMatchInlineSnapshot(`
      "<script lang="ts">
      import __vueCsf_preview from "virtual:vue-csf/test/preview";
      import { storyComponents as __vueCsf_storyComponents } from "@storybook/addon-vue-csf/internal/runtime";
      const __vueCsf_meta = __vueCsf_preview.meta({});
      const { Story } = __vueCsf_storyComponents(__vueCsf_meta, "DJYSgHpAr2SZJDc8");
      </script>
      <template><Story name="A" /></template>
      <script data-x="<script" setup lang="ts">
      import preview from '#.storybook/preview';

      </script>
      "
    `);
    expect(() => compileScript(parse(code, { filename }).descriptor, { id: 'abc' })).not.toThrow();
  });

  it('maps the moved code back to the stories file', () => {
    const result = moved(source);
    expect(result.map.sources).toEqual([filename]);
    expect(result.map.sourcesContent).toEqual([source]);
    expect(sourceLineOf(result, 'const __vueCsf_meta')).toBe(
      'const { Story, Template: T } = preview.meta({'
    );
    expect(sourceLineOf(result, "args: { label: 'Button' }")).toBe("  args: { label: 'Button' },");
    expect(sourceLineOf(result, 'const count')).toBe('const count = ref(0);');
  });
});
