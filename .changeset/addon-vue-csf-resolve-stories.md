---
'@storybook/addon-vue-csf': patch
---

The canvas and the docs agree on what a story renders. An empty `<Template>` renders nothing in both, and a story that sets `:play` to `undefined` runs the `play` function of the story it extends.
