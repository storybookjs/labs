<script setup lang="ts">
import preview from '#.storybook/preview';
import EmptyTemplateTag from './EmptyTemplateTag.vue';

/** A tag, in a file whose `<Template>` is empty. */
const { Story, Template } = preview.meta({
  title: 'Fixtures/Empty file template',
  component: EmptyTemplateTag,
});
</script>

<template>
  <Template></Template>

  <!-- Rendered by the empty template of the file: nothing renders. -->
  <Story name="Default" :args="{ label: 'Tag' }" />

  <!-- A story with content of its own does not use the template of the file. -->
  <Story name="Own content" :args="{ label: 'Tag' }">Ignored</Story>
</template>
