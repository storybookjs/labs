<script setup lang="ts">
import preview from '#.storybook/preview';
import Slider from './Slider.vue';

// Args only: every story renders the meta component with its args.
/**
 * An input where the user selects a value from within a given range (reka-ui's `Slider`, with the
 * look of its demos).
 */
const { Story } = preview.meta({
  title: 'Slider',
  component: Slider,
  args: { modelValue: [50] },
  tags: ['reka', 'autodocs'],
});
</script>

<template>
  <!-- One thumb, at the middle of the range. -->
  <Story name="Default" />
  <Story name="Range" :args="{ modelValue: [20, 70], label: 'Price' }" />
  <Story name="Inverted" :args="{ inverted: true }" />
  <Story name="Stepped" :args="{ step: 10, modelValue: [30] }" />
  <!-- inherits the args (and tags) of "Range" -->
  <Story name="Range disabled" extend="Range" :args="{ disabled: true }" :tags="['disabled']" />
</template>
