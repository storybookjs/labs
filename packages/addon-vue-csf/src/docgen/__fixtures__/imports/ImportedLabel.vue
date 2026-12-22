<script setup lang="ts">
defineProps<{ text?: string }>();
</script>

<template>
  <label>{{ text }}<slot /></label>
</template>
