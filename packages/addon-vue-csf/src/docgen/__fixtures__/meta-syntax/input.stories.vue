<script setup lang="ts">
import preview from '#.storybook/preview';
import SyntaxCard from './SyntaxCard.vue';

/** A meta with quoted and computed keys, a template literal title and a TypeScript wrapper. */
// prettier-ignore
const { Story } = preview.meta({
  title: `Fixtures/Meta syntax`,
  ['component']: SyntaxCard,
  'tags': ['autodocs'],
  // Docgen does not read it: the CSF text leaves it out.
  parameters: { layout: 'centered' },
} satisfies Record<string, unknown>);
</script>

<template>
  <Story name="Default" />
</template>
