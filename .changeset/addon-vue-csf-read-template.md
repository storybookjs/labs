---
'@storybook/addon-vue-csf': minor
---

The template of a stories file holds `<Story>` components, and at most one `<Template>`. A `<Story>` takes a `name`, an `export-name` or both, and `extend="Primary"` starts from the args, annotations and content of another story of the file. Other content at the root of the template, `v-if` and `v-for` on a `<Story>`, and two stories with the same name are errors.
