<script setup lang="ts">
import { inject } from 'vue';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview';
import { themeKey } from '../theme.ts';
import Progress from './Progress.vue';

const { Story } = preview.meta({
  title: 'Progress',
  component: Progress,
  args: { label: 'Progress' },
});

// Provided by the preview's `setup()`: the read mount applies it too, so this works while the
// stories are read as well as on screen. (The meta cannot use it: it runs at module level, outside
// of any component.)
const theme = inject(themeKey)!;
</script>

<template>
  <Story
    name="Half"
    :args="{ value: 50, label: theme.progressLabel }"
    :play="
      async ({ canvas }) => {
        const bar = canvas.getByRole('progressbar');
        await expect(bar).toHaveAttribute('aria-valuenow', '50');
        await expect(canvas.getByText('Loading 50%')).toBeVisible();
      }
    "
  />
  <Story name="Complete" :args="{ value: 100 }" />
  <Story name="Indeterminate" :args="{ value: null }" />

  <!-- Static markup: the component and args are not used. -->
  <Story name="About" as-child>
    <p class="px-3 py-4 w-[300px] text-sm rounded-md bg-slate-500/80 text-slate-100">
      When there is no value provided, the progress indicator will be
      <code class="text-green-400">indeterminate</code>.
    </p>
  </Story>
</template>
