<script setup lang="ts">
defineProps<{
  tone?: 'neutral' | 'success' | 'danger';
}>();

defineSlots<{
  default(): unknown;
}>();
</script>

<template>
  <span :class="tone ?? 'neutral'"><slot /></span>
</template>
