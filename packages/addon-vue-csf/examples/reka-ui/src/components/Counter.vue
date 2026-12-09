<script setup lang="ts">
// A button that shows a count it gets as a prop and reports clicks: the count lives in the story.
defineProps<{ label: string; count: number }>();
defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    class="px-4 h-[35px] rounded bg-white text-violet11 font-medium shadow-[0_2px_10px] shadow-blackA7 hover:bg-mauve3"
    @click="$emit('click')"
  >
    {{ label }}: {{ count }}
  </button>
</template>
