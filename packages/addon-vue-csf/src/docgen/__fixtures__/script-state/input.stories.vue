<script setup lang="ts">
import { ref } from 'vue';

import preview from '#.storybook/preview';
import StateCounter from './StateCounter.vue';
import { start } from './values.ts';

/** A counter, in stories that use what the scripts declare. */
const { Story } = preview.meta({
  title: 'Fixtures/Script state',
  component: StateCounter,
  args: { count: 0 },
});

const count = ref(start);
</script>

<template>
  <!-- Args that read the state of the script are not known to the snippet. -->
  <Story name="Stateful args" :args="{ count, onIncrement: () => count++ }" />

  <!-- A template that reads the state of the script gets a warning. -->
  <Story name="Stateful template">
    <template #template>
      <StateCounter :count="count" @increment="count++" />
    </template>
  </Story>

  <!-- An import is added to the snippet. -->
  <Story name="Imported value">
    <template #template>
      <StateCounter :count="start" />
    </template>
  </Story>
</template>
