<script setup lang="ts">
import { CheckboxIndicator, CheckboxRoot } from 'reka-ui';
import { ref } from 'vue';
import { expect } from 'storybook/test';
import type { StoryContext } from '@storybook/addon-vue-csf';

import preview from '#.storybook/preview';
import Checkbox from './Checkbox.vue';
import Icon from './Icon.vue';

const { Story } = preview.meta({
  title: 'Checkbox',
  component: Checkbox,
  args: { label: 'Checkbox' },
});

// Local state, bound with `v-model` in the stories' `#template`.
const checkboxOne = ref<boolean | 'indeterminate'>('indeterminate');
const accepted = ref<boolean | 'indeterminate'>(false);
const customStringState = ref<string>('no');

// Runs against the instance on screen: `accepted` is the ref the story renders.
const acceptTerms = async ({ canvas, userEvent }: StoryContext<typeof Story>) => {
  const checkbox = canvas.getByRole('checkbox', { name: 'Accept terms' });
  await expect(checkbox).toHaveAttribute('aria-checked', 'false');
  await userEvent.click(checkbox);
  await expect(checkbox).toHaveAttribute('aria-checked', 'true');
  await expect(accepted.value).toBe(true);
  await expect(canvas.getByText('v-model value: true')).toBeVisible();
};
</script>

<template>
  <Story name="Indeterminate">
    <template #template="{ args }">
      <div class="flex flex-col gap-2.5">
        <Checkbox v-bind="args" v-model="checkboxOne" />
        <span class="text-sm text-white">v-model value: {{ checkboxOne }}</span>
      </div>
    </template>
  </Story>

  <Story name="Accept terms" :play="acceptTerms">
    <template #template="{ args }">
      <div class="flex flex-col gap-4">
        <Checkbox v-bind="args" v-model="accepted" label="Accept terms" required />
        <span class="text-sm text-white">v-model value: {{ accepted }}</span>
      </div>
    </template>
  </Story>

  <Story name="Disabled" :args="{ disabled: true, label: 'Disabled checkbox' }" />

  <Story name="Custom string values">
    <template #template>
      <div class="flex flex-col gap-4 text-white">
        <label class="flex flex-row gap-4 items-center">
          <CheckboxRoot
            v-model="customStringState"
            true-value="yes"
            false-value="no"
            class="shadow-blackA7 hover:bg-violet3 flex h-[25px] w-[25px] appearance-none items-center justify-center rounded-[4px] bg-white shadow-[0_2px_10px] outline-none focus-within:shadow-[0_0_0_2px_black]"
          >
            <CheckboxIndicator
              class="bg-white h-full w-full rounded flex items-center justify-center"
            >
              <Icon name="check" class="h-4 w-4 text-black" />
            </CheckboxIndicator>
          </CheckboxRoot>
          <span class="select-none">Accept terms</span>
        </label>
        <span class="text-sm">v-model value: "{{ customStringState }}"</span>
      </div>
    </template>
  </Story>
</template>
