<script setup lang="ts">
import preview from '#.storybook/preview';
import EmptySlotPanel from './EmptySlotPanel.vue';

/** A panel with a default and a footer slot. */
const { Story } = preview.meta({
  title: 'Fixtures/Empty slots',
  component: EmptySlotPanel,
});
</script>

<template>
  <!-- A body and a footer. -->
  <Story name="Filled">
    <p>Body</p>
    <template #footer>Footer</template>
  </Story>

  <!-- A slot on the story without content is no slot: the content of the story it extends. -->
  <Story name="Slot without content" extend="Filled" #footer></Story>

  <!-- An empty `<template #footer>` is an empty footer, instead of the content it extends. -->
  <Story name="Empty footer" extend="Filled">
    <template #footer></template>
  </Story>
</template>
