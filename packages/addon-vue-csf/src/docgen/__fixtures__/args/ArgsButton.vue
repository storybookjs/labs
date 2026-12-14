<script setup lang="ts">
withDefaults(
  defineProps<{
    /** The text of the button. */
    label: string;
    /** How much room the button takes. */
    size?: 'small' | 'medium' | 'large';
    disabled?: boolean;
  }>(),
  { size: 'medium' }
);

defineEmits<{
  /** The button was clicked. */
  click: [event: MouseEvent];
}>();
</script>

<template>
  <button :class="size" :disabled="disabled" @click="$emit('click', $event)">{{ label }}</button>
</template>
