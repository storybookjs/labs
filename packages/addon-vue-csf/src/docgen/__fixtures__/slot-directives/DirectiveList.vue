<script setup lang="ts">
defineSlots<{
  default(props: { n?: number }): unknown;
  footer(): unknown;
}>();
</script>

<template>
  <div><slot :n="1" /></div>
  <footer><slot name="footer" /></footer>
</template>
