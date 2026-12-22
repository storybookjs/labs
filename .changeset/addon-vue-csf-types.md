---
'@storybook/addon-vue-csf': minor
---

`preview.meta()` returns typed `Story` and `Template` components in a `.stories.vue` file. `<Story>` checks `:args` against the props of the meta's `component`, and asks for the required args the meta does not set, unless the story has `extend` or `as-child`. Slots are typed too: those of the component, and `args` and `context` in `#template`. To get the types, import `vueCsf` from `@storybook/addon-vue-csf` in `.storybook/preview.ts` and add it to `definePreview`: `addons: [vueCsf()]`.
