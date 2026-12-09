<script setup lang="ts">
import preview from '#.storybook/preview';
import Card from './Card.vue';
import { rendersSlotArgs, slotArgs } from './slot-args.ts';

// Args that are slots are rendered as slots, as by `@storybook/vue3`'s default render
// (compare with `SlotArgs.stories.ts`).
/** A card with a heading, a body and a footer. */
const { Story } = preview.meta({
  title: 'Slot args/Vue CSF',
  component: Card,
  args: slotArgs,
  tags: ['autodocs'],
});
</script>

<template>
  <Story name="Slot args" :play="rendersSlotArgs" />
  <!-- A slot written on `<Story>` wins over the slot arg of the same name. -->
  <Story
    name="Forwarded slot wins"
    :play="(context) => rendersSlotArgs({ ...context, footer: 'Footer from markup' })"
  >
    <template #footer>Footer from markup</template>
  </Story>
</template>
