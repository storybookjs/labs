<script setup lang="ts">
defineProps<{ x?: number }>();
defineSlots<{
  default(props: { value?: number; x?: number; n?: number }): unknown;
  footer(props: { x?: number }): unknown;
}>();
</script>

<template>
  <div><slot :value="1" :x="x" :n="3" /></div>
  <footer><slot name="footer" :x="x" /></footer>
</template>
