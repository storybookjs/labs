<script setup lang="ts">
// reka-ui's `Checkbox/story/_Checkbox.vue`, with its look.
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui';

import Icon from './Icon.vue';

defineProps<{ label: string; disabled?: boolean; required?: boolean }>();
const checked = defineModel<boolean | 'indeterminate'>({ default: false });
</script>

<template>
  <label class="flex flex-row gap-4 items-center text-white">
    <CheckboxRoot
      v-model="checked"
      :disabled="disabled"
      :required="required"
      class="shadow-blackA7 hover:bg-violet3 flex h-[25px] w-[25px] appearance-none items-center justify-center rounded-[4px] bg-white shadow-[0_2px_10px] outline-none focus-within:shadow-[0_0_0_2px_black] data-[disabled]:bg-mauve9"
    >
      <CheckboxIndicator class="bg-white h-full w-full rounded flex items-center justify-center">
        <Icon v-if="checked === 'indeterminate'" name="divider" class="h-4 w-4 text-black" />
        <Icon v-else-if="checked" name="check" class="h-4 w-4 text-black" />
      </CheckboxIndicator>
    </CheckboxRoot>
    <span class="select-none">{{ label }}</span>
  </label>
</template>
