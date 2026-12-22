---
'@storybook/addon-vue-csf': minor
---

First release: write Storybook stories for Vue as single-file components. A `.stories.vue` file calls `preview.meta()` in `<script setup>` and writes each story as a `<Story>` in its template:

```vue
<script setup lang="ts">
import preview from '#.storybook/preview';
import Button from './Button.vue';

const { Story } = preview.meta({ component: Button });
</script>

<template>
  <Story name="Primary" :args="{ label: 'Button' }" />
</template>
```

To set it up:

- add `@storybook/addon-vue-csf` to the `addons` of `.storybook/main.ts`, and `../src/**/*.stories.vue` to its `stories`;
- create the preview with `definePreview`, and import it with a relative path, or as `#.storybook/preview` with `"#.storybook/preview": "./.storybook/preview.ts"` in the `imports` of `package.json`.

Needs Storybook 11 with `@storybook/vue3-vite`, Vue 3.5, Vite 6.3 or later, `@vitejs/plugin-vue` 5.2 or later and Node.js 22.19 or later.
