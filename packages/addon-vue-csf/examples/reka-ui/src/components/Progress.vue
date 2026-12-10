<script setup lang="ts">
// reka-ui's `Progress/story/Progress.story.vue` ("Loop" and "Indeterminate"), with its look.
import { ProgressIndicator, ProgressRoot } from 'reka-ui';

const props = withDefaults(defineProps<{ value?: number | null; max?: number; label: string }>(), {
  value: null,
  max: 100,
});
</script>

<template>
  <ProgressRoot
    :model-value="props.value"
    :max="max"
    class="relative flex items-center justify-center w-[300px] h-8 overflow-hidden rounded-full bg-blackA9"
  >
    <ProgressIndicator
      class="w-full h-full transition-transform duration-1000 bg-white"
      :class="{ 'bg-white/20': props.value === null }"
      :style="
        props.value === null
          ? undefined
          : `transform: translateX(-${100 - (props.value / max) * 100}%)`
      "
    />
    <div
      class="absolute font-mono text-xs font-bold tracking-widest text-center text-green-400 uppercase pointer-events-none"
    >
      {{ props.value === null ? `${label}…` : `${label} ${props.value}%` }}
    </div>
  </ProgressRoot>
</template>
