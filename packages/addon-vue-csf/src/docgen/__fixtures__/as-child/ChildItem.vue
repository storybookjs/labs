<script setup lang="ts">
defineProps<{
  done?: boolean;
}>();
</script>

<template>
  <li :class="{ done }"><slot /></li>
</template>
