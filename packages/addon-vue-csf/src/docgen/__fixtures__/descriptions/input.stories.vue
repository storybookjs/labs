<script setup lang="ts">
import preview from '#.storybook/preview';
import DescribedNote from './DescribedNote.vue';

const { Story } = preview.meta({
  title: 'Fixtures/Descriptions',
  component: DescribedNote,
});
</script>

<template>
  <!--
    * The first line.
    *
    * The second line, without the stars.
  -->
  <Story name="Starred" />

  <!-- Kept above a tool directive. -->
  <!-- eslint-disable-next-line vue/no-x -->
  <Story name="Above a directive" />

  <!-- prettier-ignore -->
  <Story name="Formatter directive" />

  <!-- @ts-expect-error -->
  <Story name="TypeScript directive" />

  <!-- v8 ignore next -->
  <!-- istanbul ignore next -->
  <Story name="Coverage directives" />

  <Story name="Without a comment" />
</template>
