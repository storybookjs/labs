<!--
  Type tests for `<Story>`, checked by `vue-tsc` (`pnpm typecheck`). Not a stories file: nothing
  imports or renders it.
-->
<script setup lang="ts">
import preview from '#.storybook/preview';
import List from './List.vue';
import Checkbox from '../components/Checkbox.vue';

const { Story } = preview.meta({ component: List, args: { items: [1, 2] } });
const { Story: CheckboxStory } = preview.meta({ component: Checkbox });
</script>

<template>
  <!-- Forwarded slots are typed from the component's slots. -->
  <Story name="Scoped slot">
    <template #item="{ n }">{{ n.toFixed(1) }}</template>
    <b>default slot</b>
  </Story>
  <Story name="Wrong slot prop">
    <template #item="{ n }">
      <!-- @vue-expect-error `n` is a number -->
      {{ n.toUpperCase() }}
    </template>
  </Story>
  <Story name="Unknown slot">
    <!-- @vue-expect-error `List` has no `nope` slot -->
    <template #nope="{ x }">{{ x }}</template>
  </Story>
  <Story name="Template slot">
    <template #template="{ args }">{{ args.items.length }}</template>
  </Story>

  <!-- Required args: `label` is not set in the meta. -->
  <!-- @vue-expect-error `args.label` is required -->
  <CheckboxStory name="Missing label" />
  <!-- @vue-expect-error `label` is a string -->
  <CheckboxStory name="Wrong type" :args="{ label: 1 }" />
  <CheckboxStory name="Ok" :args="{ label: 'x' }" />
  <CheckboxStory name="Extends" extend="Ok" />
  <CheckboxStory name="Static" as-child><p>static</p></CheckboxStory>
  <CheckboxStory name="Unknown arg" :args="{ label: 'x' }">
    <template #template="{ args }">
      <!-- @vue-expect-error `nope` is not an arg -->
      {{ args.nope }}
    </template>
  </CheckboxStory>
  <!-- @vue-expect-error `argz` is not a prop of <Story> -->
  <CheckboxStory name="Typo" :argz="{}" :args="{ label: 'x' }" />
</template>
