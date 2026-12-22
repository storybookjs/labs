---
'@storybook/addon-vue-csf': patch
---

Most errors in a stories file give its line and column, and Vite's error overlay shows the code. Errors that compare stories, such as duplicate names or an unknown `extend`, only name the file. All are Storybook errors, with an `SB_ADDON_VUE-CSF` code.
