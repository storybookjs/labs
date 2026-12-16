<script setup lang="ts">
import preview from '#.storybook/preview';
import ArgsButton from './ArgsButton.vue';

/** A button that only takes props. */
const { Story } = preview.meta({
  title: 'Fixtures/Args',
  component: ArgsButton,
  args: { label: 'Button' },
});
</script>

<template>
  <!-- The args of the meta. -->
  <Story name="Default" />

  <!-- A story sets args of its own. -->
  <Story name="Large" :args="{ label: 'Large button', size: 'large' }" />

  <!-- The args of the story it extends, with its own on top. -->
  <Story name="Large disabled" extend="Large" :args="{ disabled: true }" />
</template>
