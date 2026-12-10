<script setup lang="ts">
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionRoot,
  AccordionTrigger,
} from 'reka-ui';
import { expect, waitFor } from 'storybook/test';

import preview from '#.storybook/preview';
import Icon from './Icon.vue';

// `<Template>` renders every story; the stories differ by their args.
const { Story, Template } = preview.meta({
  title: 'Accordion',
  component: AccordionRoot,
  args: { type: 'single', defaultValue: 'item-1' },
});

const items = [
  {
    value: 'item-1',
    title: 'Is it accessible?',
    content: 'Yes. It adheres to the WAI-ARIA design pattern.',
  },
  {
    value: 'item-2',
    title: 'Is it unstyled?',
    content: "Yes. It's unstyled by default, giving you freedom over the look and feel.",
  },
  {
    value: 'item-3',
    title: 'Can it be animated?',
    content: 'Yes! You can use the transition prop to configure the animation.',
  },
];
</script>

<template>
  <Template v-slot="{ args }">
    <AccordionRoot
      v-bind="args"
      class="w-[300px] rounded-md bg-mauve6 shadow-[0_2px_10px] shadow-black/5"
    >
      <AccordionItem
        v-for="item in items"
        :key="item.value"
        class="accordion-item"
        :value="item.value"
      >
        <AccordionHeader class="flex">
          <AccordionTrigger class="accordion-trigger group">
            {{ item.title }}
            <Icon
              name="chevron"
              class="h-5 w-5 text-violet10 transition-transform duration-300 group-data-[state=open]:rotate-180"
            />
          </AccordionTrigger>
        </AccordionHeader>
        <AccordionContent
          class="overflow-hidden bg-mauve2 text-[15px] text-mauve11 data-[state=open]:animate-slideDown data-[state=closed]:animate-slideUp"
        >
          <div class="px-5 py-4">{{ item.content }}</div>
        </AccordionContent>
      </AccordionItem>
    </AccordionRoot>
  </Template>

  <Story name="Single" />
  <Story
    name="Collapsible"
    extend="Single"
    :args="{ collapsible: true }"
    :play="
      async ({ canvas, userEvent }) => {
        const trigger = canvas.getByRole('button', { name: 'Is it accessible?' });
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await userEvent.click(trigger);
        await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'));
      }
    "
  />
  <Story name="Multiple" :args="{ type: 'multiple', defaultValue: ['item-1', 'item-3'] }" />
</template>
