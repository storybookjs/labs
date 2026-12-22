<script setup lang="ts">
defineSlots<{
  default(): unknown;
  footer(): unknown;
}>();
</script>

<template>
  <section>
    <main><slot /></main>
    <footer><slot name="footer" /></footer>
  </section>
</template>
