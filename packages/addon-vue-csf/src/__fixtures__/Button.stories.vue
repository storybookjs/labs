<script setup lang="ts">
import { ref } from 'vue';
import preview from '#.storybook/preview';
import Button from './Button.vue';

const { Story, Template: T } = preview.meta({
  title: 'Atoms/Button',
  component: Button,
  args: { label: 'Button' },
  tags: ['autodocs'],
});

const count = ref(0);
</script>

<template>
  <T v-slot="{ args }"><Button v-bind="args" /></T>

  <Story name="Primary" :args="{ variant: 'primary' }" :tags="['a', 'b']" />

  <!-- children are forwarded to the component's slots -->
  <Story name="With icon" :args="{ variant: 'primary' }">
    <i>*</i> Star
    <template #badge="{ value }">{{ value }}</template>
  </Story>

  <Story name="Counter">
    <template #template="{ args }">
      <Button v-bind="args" @click="count++">Clicked {{ count }}</Button>
    </template>
  </Story>

  <story export-name="Guidelines" as-child>
    <p>Use one primary button per view.</p>
  </story>

  <Story name="Primary disabled" extend="Primary" :args="{ disabled: true }" />
</template>
