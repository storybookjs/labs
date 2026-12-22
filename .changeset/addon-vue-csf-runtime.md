---
'@storybook/addon-vue-csf': minor
---

Choose what a story renders:

- `<Story name="Primary" />` renders the meta's `component` with the args of the story;
- slots written in a `<Story>` are passed to the component;
- `<template #template="{ args, context }">` replaces what the story renders;
- `as-child` renders the content of the `<Story>` as is, without the component;
- a `<Template v-slot="{ args, context }">` at the root of the file renders every story without content of its own. Take it from the meta call: `const { Story, Template } = preview.meta({ … })`.

The meta cannot have a `render`: use `<Template>`. Stories can use the state and functions of `<script setup>`, and `inject()` what the `setup()` of the preview provides. A `:play` function cannot call `mount`: use `beforeEach` for what must run before the story is mounted.
