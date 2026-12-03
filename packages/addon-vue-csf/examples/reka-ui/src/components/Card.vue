<script setup lang="ts">
// A card in the style of reka-ui's demos, with a default and a named slot.
defineProps<{ heading: string }>();
defineSlots<{ default(): unknown; footer(): unknown }>();
</script>

<template>
  <section class="w-[300px] rounded-md bg-white p-5 shadow-[0_2px_10px] shadow-blackA4">
    <h2 class="mb-2.5 text-[15px] font-medium text-violet12">{{ heading }}</h2>
    <main class="text-[15px] leading-normal text-mauve11"><slot /></main>
    <footer class="mt-4 text-[13px] text-mauve10"><slot name="footer" /></footer>
  </section>
</template>
