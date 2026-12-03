<script setup lang="ts">
// The root of reka-ui's `Tabs/story/Tabs.story.vue`; the stories pass the list and panels as slot content.
import { TabsRoot } from 'reka-ui';

withDefaults(defineProps<{ defaultValue?: string; orientation?: 'horizontal' | 'vertical' }>(), {
  defaultValue: 'tab1',
  orientation: 'horizontal',
});
</script>

<template>
  <TabsRoot
    :default-value="defaultValue"
    :orientation="orientation"
    class="flex w-[300px] shadow-[0_2px_10px] shadow-blackA4 data-[orientation=horizontal]:flex-col"
  >
    <slot />
  </TabsRoot>
</template>
