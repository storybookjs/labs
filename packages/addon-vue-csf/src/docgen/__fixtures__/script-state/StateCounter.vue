<script setup lang="ts">
defineProps<{
  count: number;
}>();

defineEmits<{
  increment: [];
}>();
</script>

<template>
  <button @click="$emit('increment')">Count: {{ count }}</button>
</template>
