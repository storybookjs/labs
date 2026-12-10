<script setup lang="ts">
import preview from './.storybook/preview';
import Button from './Button.vue';

const { Story } = preview.meta({ title: 'Atoms/Button', component: Button, tags: ['autodocs'] });
</script>

<template>
  <Story name="Disabled" extend="Primary" />
  <Story name="Primary" :tags="['a']" />
  <Story name="Größe" />
</template>

<style scoped>
p {
  color: red;
}
</style>
