<script setup lang="ts">
import preview from '#.storybook/preview';
import IdBadge from './IdBadge.vue';

/** A meta with an `id`, which the ids of the stories start with instead of the title. */
const { Story } = preview.meta({
  title: 'Fixtures/Meta id',
  // A template literal, read like a string.
  id: `fixed-id`,
  component: IdBadge,
});

const text = '2';
</script>

<template>
  <!-- The id of a story comes from its export name, not from its name. -->
  <Story name="One" export-name="First" as-child>
    <IdBadge text="1" />
  </Story>

  <!-- Its warning is found by that id. -->
  <Story name="Two" export-name="Second" as-child>
    <IdBadge :text="text" />
  </Story>
</template>
