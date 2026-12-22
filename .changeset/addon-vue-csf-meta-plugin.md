---
'@storybook/addon-vue-csf': minor
---

The `preview.meta()` call of `<script setup>` runs once for the file, not each time a story renders. Its argument can use imports and the constants of a plain `<script>` (except for `title`, `id` and `tags`, which are written as literals), but not the variables of `<script setup>`: an error names the variable to move.
