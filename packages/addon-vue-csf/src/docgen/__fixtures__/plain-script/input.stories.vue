<script lang="ts">
type Tone = 'calm' | 'loud';

const TEXT = 'Hello';
const LOUD: Tone = 'loud';
</script>

<script setup lang="ts">
import preview from '#.storybook/preview';
import PlainLabel from './PlainLabel.vue';

/** A label, in stories that read constants of the plain script. */
const { Story } = preview.meta({
  title: 'Fixtures/Plain script',
  component: PlainLabel,
  args: { text: TEXT },
});
</script>

<template>
  <!-- The args of the meta read a constant. -->
  <Story name="Default" />

  <!-- The args of a story read a constant. -->
  <Story name="Loud" :args="{ tone: LOUD }" />

  <!-- A comment that writes the end of a block comment, */, and an escaped one, *\/, as they are. -->
  <Story name="Closing comment" :args="{ text: '*/' }" />
</template>
