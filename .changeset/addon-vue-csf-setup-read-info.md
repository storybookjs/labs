---
'@storybook/addon-vue-csf': minor
---

The `setup()` functions of the preview know which stories file is read. They already ran once per `.stories.vue` file, outside of any story, to read its stories. They now get a third argument then, typed `StoriesReadInfo`: the import path of the file as `fileName`, and as `parameters` those of the preview merged with those of `preview.meta()`. A framework or a preview can use it to install what the script of the file needs, such as a router on the right route. The second argument, the story context, is still `undefined` during the read.
