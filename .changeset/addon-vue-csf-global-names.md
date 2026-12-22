---
'@storybook/addon-vue-csf': patch
---

Allow story names that are also JavaScript globals, such as `Object`, `Map` or `Error`. When a name gives an export name that is not valid or already taken, the error suggests an `export-name`.
