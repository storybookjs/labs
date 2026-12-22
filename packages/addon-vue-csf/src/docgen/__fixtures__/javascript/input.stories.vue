<script>
const TEXT = 'Text';
let count = 0;
count++;
</script>

<script setup>
import preview from '#.storybook/preview';
import JsLabel from './JsLabel.vue';

/** A stories file without TypeScript. */
const { Story } = preview.meta({
  title: 'Fixtures/JavaScript',
  component: JsLabel,
});
</script>

<template>
  <!-- Reads a constant of the plain script. -->
  <Story name="Constant" :args="{ text: TEXT }" />
</template>
