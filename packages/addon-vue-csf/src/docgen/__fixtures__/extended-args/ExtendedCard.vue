<script setup lang="ts">
defineProps<{ heading?: string; size?: string; wide?: boolean }>();
</script>

<template>
  <section :class="{ wide }" :data-size="size">
    <h2>{{ heading }}</h2>
    <slot />
  </section>
</template>
