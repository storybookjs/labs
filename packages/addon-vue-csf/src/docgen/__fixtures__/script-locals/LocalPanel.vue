<script setup lang="ts">
defineProps<{ heading?: string }>();
defineSlots<{ default(props: { x?: number }): unknown }>();
</script>

<template>
  <section>
    <h2>{{ heading }}</h2>
    <slot :x="1" />
  </section>
</template>
