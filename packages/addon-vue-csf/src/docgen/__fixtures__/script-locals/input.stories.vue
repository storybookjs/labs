<script setup lang="ts">
import { defineComponent } from 'vue';

import preview from '#.storybook/preview';
import LocalPanel from './LocalPanel.vue';

/** A panel, in stories whose templates use what the script declares. Each gets a warning. */
const { Story } = preview.meta({
  title: 'Fixtures/Script locals',
  component: LocalPanel,
});

const LocalThing = defineComponent({});
const heading = 'Heading';
const attribute = 'title';
const fallback = 1;
</script>

<template>
  <Story name="Component" as-child>
    <LocalThing />
  </Story>

  <Story name="Same-name shorthand" as-child>
    <LocalPanel :heading />
  </Story>

  <Story name="Dynamic argument" as-child>
    <LocalPanel :[attribute]="1" />
  </Story>

  <Story name="Default of a slot prop" as-child>
    <LocalPanel #default="{ x = fallback }">{{ x }}</LocalPanel>
  </Story>
</template>
