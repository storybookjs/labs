<script setup lang="ts">
defineProps<{
  ordered?: boolean;
}>();
</script>

<template>
  <component :is="ordered ? 'ol' : 'ul'"><slot /></component>
</template>
