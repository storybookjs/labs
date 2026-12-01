<script setup lang="ts">
// reka-ui's `Slider/story/_Slider.vue`, with its look.
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';

withDefaults(
  defineProps<{
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    inverted?: boolean;
    orientation?: 'horizontal' | 'vertical';
    label?: string;
  }>(),
  { min: 0, max: 100, step: 1, orientation: 'horizontal', label: 'Volume' }
);
const value = defineModel<number[]>({ default: () => [50] });
</script>

<template>
  <SliderRoot
    :model-value="value"
    :min="min"
    :max="max"
    :step="step"
    :disabled="disabled"
    :inverted="inverted"
    :orientation="orientation"
    name="slider"
    @update:model-value="(next) => next && (value = next)"
    class="relative flex items-center select-none touch-none w-[200px] h-5 data-[disabled]:opacity-50"
  >
    <SliderTrack class="bg-blackA10 relative grow rounded-full h-[3px]">
      <SliderRange class="absolute bg-white rounded-full h-full" />
    </SliderTrack>
    <SliderThumb
      v-for="(_, index) in value"
      :key="index"
      v-bind="{ 'aria-label': label }"
      class="block w-5 h-5 bg-white shadow-[0_2px_10px] shadow-blackA7 rounded-[10px] hover:bg-violet3 focus:outline-none focus:shadow-[0_0_0_5px] focus:shadow-blackA8"
    />
  </SliderRoot>
</template>
