<script setup lang="ts">
defineProps<{
  label: string;
  /** Shown under the field when it is set. */
  error?: string;
}>();

const model = defineModel<string>();
</script>

<template>
  <label>
    {{ label }}
    <input v-model="model" />
    <small v-if="error">{{ error }}</small>
  </label>
</template>
