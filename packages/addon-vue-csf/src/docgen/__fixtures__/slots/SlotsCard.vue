<script setup lang="ts">
defineProps<{
  heading: string;
}>();

defineSlots<{
  /** The body of the card. */
  default(): unknown;
  /** Shown under the body, with the year. */
  footer(props: { year: number }): unknown;
}>();
</script>

<template>
  <section>
    <h2>{{ heading }}</h2>
    <main><slot /></main>
    <footer><slot name="footer" :year="2026" /></footer>
  </section>
</template>
