---
'@storybook/addon-vue-csf': minor
---

Stories written in `.stories.vue` files show up in the sidebar, with the `title`, `id` and `tags` of their meta. Storybook reads them without running the file, so these values, and the `name`, `export-name`, `extend`, `tags` and `as-child` of a `<Story>`, have to be static.
