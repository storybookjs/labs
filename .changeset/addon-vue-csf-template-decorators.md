---
'@storybook/addon-vue-csf': patch
---

With `runtimeCompiler: false`, compile the `template` of decorators set on a `<Story>`, made with `defineComponent`, or picked by a condition. A warning lists the templates left as they are because they are not static strings, and the entries of `templateCompilation.include` that match nothing.
