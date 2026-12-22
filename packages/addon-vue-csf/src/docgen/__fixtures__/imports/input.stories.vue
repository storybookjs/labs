<script lang="ts">
import { label, sizes as allSizes } from './labels.ts';

console.log(label, allSizes);
</script>

<script setup lang="ts">
import './setup.ts';

import preview from '#.storybook/preview';
import ImportedLabel from './ImportedLabel.vue';
import QuotedLabel from "./it's/QuotedLabel.vue";
import { label, type Size } from './labels.ts';
import type { Size as LabelSize } from './labels.ts';

/** A label, in stories that use what the scripts import. */
const { Story } = preview.meta({
  title: 'Fixtures/Imports',
  component: ImportedLabel,
});

const size: Size | LabelSize = 'small';
</script>

<template>
  <!-- The snippet only has the import its template uses. -->
  <Story name="Value" as-child>
    <b>{{ label }}</b>
  </Story>

  <!-- A path with a quote is written in double quotes. -->
  <Story name="Quoted path" as-child>
    <QuotedLabel text="Name" />
  </Story>

  <!-- An import used in a slot. -->
  <Story name="Value in a slot">
    <i>{{ allSizes.join() }}</i>
  </Story>

  <!-- Has the name of an imported type, which is not copied. -->
  <Story name="Size" :args="{ text: 'small' }" />
</template>
