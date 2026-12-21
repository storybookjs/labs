<script setup lang="ts">
defineProps<{
  /** The text of the label. */
  text: string;
  /** How loud the label is. */
  tone?: 'calm' | 'loud';
}>();
</script>

<template>
  <span :class="tone">{{ text }}</span>
</template>
