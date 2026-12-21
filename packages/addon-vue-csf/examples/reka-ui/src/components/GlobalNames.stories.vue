<script setup lang="ts">
import { expect } from 'storybook/test';

import preview from '#.storybook/preview';
import Card from './Card.vue';

// Stories named like JavaScript globals. The script still uses the globals.
const failure = new Error('Something went wrong');
const sizes = new Map([['small', 'S']]);

/** Stories whose names are JavaScript globals. */
const { Story } = preview.meta({
  title: 'Global names',
  component: Card,
});
</script>

<template>
  <Story
    name="Error"
    :args="{ heading: failure.message }"
    :play="async ({ canvas }) => expect(canvas.getByText('Something went wrong')).toBeVisible()"
  />
  <Story name="Object" :args="{ heading: Object.keys({ a: 1 }).join() }" />
  <Story name="Map" :args="{ heading: sizes.get('small') ?? '' }" />
</template>
