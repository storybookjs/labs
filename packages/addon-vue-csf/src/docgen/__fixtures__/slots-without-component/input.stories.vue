<script setup lang="ts">
import preview from '#.storybook/preview';

/** Stories whose meta has no component to take their slots. */
const { Story } = preview.meta({
  title: 'Fixtures/Slots without component',
});
</script>

<template>
  <!-- A named slot has no component to go to: nothing renders. -->
  <Story name="Named slot">
    <template #footer>Footer</template>
  </Story>

  <!-- The default slot renders alone. -->
  <Story name="Default and named slots">
    <p>Body</p>
    <template #footer>Footer</template>
  </Story>
</template>
