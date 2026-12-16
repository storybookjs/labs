<script setup lang="ts">
import preview from '#.storybook/preview';
import SlotsCard from './SlotsCard.vue';

/** A card with a default and a scoped slot. */
const { Story } = preview.meta({
  title: 'Fixtures/Slots',
  component: SlotsCard,
  args: { heading: 'Card' },
});
</script>

<template>
  <!-- Slots given as args. -->
  <Story name="Slot args" :args="{ default: 'Body', footer: 'Footer' }" />

  <!-- The content of the story goes to the default slot. -->
  <Story name="Default slot">
    <p>A <strong>rich</strong> body.</p>
  </Story>

  <!-- Named and scoped slots are written as on the component. -->
  <Story name="Named slots" :args="{ heading: 'With a footer' }">
    <p>Body</p>
    <template #footer="{ year }">Copyright {{ year }}</template>
  </Story>

  <!-- A slot named on the story itself. -->
  <Story name="Slot on the story" #footer="{ year }">Since {{ year }}</Story>

  <!-- The content of the story it extends. -->
  <Story name="Extended" extend="Named slots" :args="{ heading: 'Extended' }" />
</template>
