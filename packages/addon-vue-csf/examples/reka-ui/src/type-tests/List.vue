<script setup lang="ts">
defineProps<{ items: number[] }>();
defineSlots<{ item(props: { n: number }): unknown; default(): unknown }>();
</script>
<template>
  <ul>
    <li v-for="n in items" :key="n"><slot name="item" :n="n" /></li>
    <slot />
  </ul>
</template>
