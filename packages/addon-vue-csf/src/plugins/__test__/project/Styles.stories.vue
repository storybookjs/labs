<script setup lang="ts">
import preview from './.storybook/preview';
import Button from './Button.vue';

const { Story } = preview.meta({ title: 'Atoms/Styles', component: Button });
</script>

<template>
  <Story name="Primary" />
</template>

<style scoped>
p {
  color: red;
}
</style>

<style scoped src="./scoped-src.css"></style>
