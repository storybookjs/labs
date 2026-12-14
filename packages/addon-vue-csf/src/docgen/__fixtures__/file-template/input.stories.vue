<script setup lang="ts">
import preview from '#.storybook/preview';
import TemplateBadge from './TemplateBadge.vue';

/** A badge, shown in a sentence by the `<Template>` of the file. */
const { Story, Template } = preview.meta({
  title: 'Fixtures/File template',
  component: TemplateBadge,
});
</script>

<template>
  <Template v-slot="{ args }">
    <p>Status: <TemplateBadge v-bind="args">Ready</TemplateBadge></p>
  </Template>

  <!-- Rendered by the template of the file. -->
  <Story name="Default" />

  <!-- The template of the file, with the args of the story. -->
  <Story name="Success" :args="{ tone: 'success' }" />

  <!-- A story with content of its own does not use the template of the file. -->
  <Story name="Own content" :args="{ tone: 'danger' }">Failed</Story>

  <!-- Neither does a story with its own template. -->
  <Story name="Own template">
    <template #template="{ args }">
      <TemplateBadge v-bind="args">Custom</TemplateBadge>
    </template>
  </Story>
</template>
