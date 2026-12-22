<script setup lang="ts">
defineProps<{ text?: string; count?: number }>();
</script>

<template>
  <p>{{ text }} {{ count }}</p>
</template>
