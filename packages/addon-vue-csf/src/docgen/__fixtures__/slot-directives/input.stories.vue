<script setup lang="ts">
import preview from '#.storybook/preview';
import DirectiveList from './DirectiveList.vue';

/** A list, in stories with a slot directive on the story itself. */
const { Story } = preview.meta({
  title: 'Fixtures/Slot directives',
  component: DirectiveList,
});
</script>

<template>
  <!-- The props of the default slot. -->
  <Story name="Scoped" v-slot="{ n }">{{ n }}</Story>

  <!-- A named slot without props. -->
  <Story name="Named" #footer>Footer</Story>

  <!-- Props with a double quote are written in single quotes. -->
  <!-- prettier-ignore -->
  <Story name="Quoted" v-slot='{ n = "x" }'>{{ n }}</Story>
</template>
