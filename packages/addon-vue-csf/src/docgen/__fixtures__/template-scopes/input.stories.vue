<script setup lang="ts">
import preview from '#.storybook/preview';
import ScopedList from './ScopedList.vue';

/** Names a template declares itself hide the ones of the script; only the latter get a warning. */
const { Story } = preview.meta({
  title: 'Fixtures/Template scopes',
  component: ScopedList,
});

const value = 1;
const item = 2;
const items = [1];
const n = 3;
const fallback = 4;
const slotName = 'footer';
</script>

<template>
  <!-- No warning: `value` is the slot prop. -->
  <Story name="Slot prop" as-child>
    <ScopedList v-slot="{ value }">{{ value }}</ScopedList>
  </Story>

  <!-- A warning for `value`: slot props are not in scope on the element itself. -->
  <Story name="Slot prop on its element" as-child>
    <ScopedList v-slot="{ value }" :x="value">{{ value }}</ScopedList>
  </Story>

  <!-- No warning: `value` is the alias of the loop. -->
  <Story name="Loop alias" as-child>
    <p v-for="(value, index) in [1, 2]" :key="index">{{ value }}</p>
  </Story>

  <!-- A warning for `items`, the source of the loop. -->
  <Story name="Loop source" as-child>
    <p v-for="item in items" :key="item">{{ item }}</p>
  </Story>

  <!-- No warning: the alias of the loop is in scope in the slot props. -->
  <Story name="Loop with a slot" as-child>
    <ScopedList v-for="item in [1]" :key="item" v-slot="{ x = item }">{{ x }}</ScopedList>
  </Story>

  <!-- A warning for `fallback`, a default in the alias of the loop. -->
  <Story name="Default in a loop" as-child>
    <p v-for="({ a = fallback }, i) of [{}]" :key="i">{{ a }}</p>
  </Story>

  <!-- A warning for `slotName`. -->
  <Story name="Dynamic slot name" as-child>
    <ScopedList>
      <template #[slotName]="{ x }">{{ x }}</template>
    </ScopedList>
  </Story>

  <!-- A warning for `fallback`, not for `n`, the slot prop of the story. -->
  <Story name="Slot of the story" v-slot="{ n = fallback }">{{ n }}</Story>
</template>
