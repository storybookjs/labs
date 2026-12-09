<script setup lang="ts">
import preview from '#.storybook/preview';
import Card from '@/components/Card.vue';

// `Card` is imported through the `@/` path alias of the tsconfig (`paths`; Vite has the same
// alias in `resolve.alias`). Compare with `PathAlias.stories.ts`.
/** A card imported through a path alias. */
const { Story } = preview.meta({
  title: 'Path alias/Vue CSF',
  component: Card,
  tags: ['autodocs'],
});
</script>

<template>
  <Story name="Heading" :args="{ heading: 'Imported through @/' }" />
  <!-- A story named like the component it documents needs its own export name. -->
  <Story name="Card" export-name="CardStory" :args="{ heading: 'A story named Card' }" />
</template>
