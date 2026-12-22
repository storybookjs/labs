<script setup lang="ts">
defineProps<{ label?: string }>();
</script>

<template>
  <button>{{ label }}<slot /></button>
</template>
