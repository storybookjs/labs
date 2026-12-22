<script setup lang="ts">
import preview from '#.storybook/preview';
import ExtendedCard from './ExtendedCard.vue';

/** A card, in stories that extend each other. */
const { Story } = preview.meta({
  title: 'Fixtures/Extended args',
  component: ExtendedCard,
  args: { heading: 'Meta' },
});

const more = { wide: true };
</script>

<template>
  <!-- Overrides the arg of the meta. -->
  <Story name="Parent" :args="{ heading: 'Parent', size: 'small' }">
    <b>Parent content</b>
  </Story>

  <!-- Its args win over the ones it extends, and it takes their content. -->
  <Story name="Child" extend="Parent" :args="{ size: 'large' }" />

  <!-- A spread stays in its place, after the args it can override. -->
  <Story name="Spread" extend="Parent" :args="{ size: 'large', ...more }" />

  <!-- An arg set after an inherited spread moves after it, to win over it. -->
  <Story name="Over a spread" extend="Spread" :args="{ size: 'tiny' }" />

  <!-- Args that are not an object literal are spread. -->
  <Story name="Variable" extend="Child" :args="more" />

  <!-- The object literal is read through its TypeScript type. -->
  <Story name="Typed" extend="Child" :args="{ size: 'medium' } as object" />
</template>
