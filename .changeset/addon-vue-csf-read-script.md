---
'@storybook/addon-vue-csf': minor
---

The script of a stories file is checked when Storybook reads it. It needs a `<script setup>`, in JavaScript or TypeScript, with one `const { Story } = preview.meta({ … })` call. A meta that Storybook cannot read without running the file, such as one with a spread or a computed `title`, is an error that says what to write instead.
