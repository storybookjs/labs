<script setup lang="ts">
import { expect } from 'storybook/test';

import preview from '#.storybook/preview';
import Card from '@/components/Card.vue';

// The example runs without Vue's runtime compiler (`runtimeCompiler: false` in `main.ts`): the
// template of this decorator is compiled at build time. Compare with `Decorators.stories.ts`.
const { Story } = preview.meta({
  title: 'Decorators/Vue CSF',
  component: Card,
  decorators: [
    (_, { args }) => ({
      setup: () => ({ args }),
      template: '<section :aria-label="`Frame of ${args.heading}`"><story /></section>',
    }),
  ],
});

const withAside = () => ({
  template: '<div><story /><aside aria-label="Declared in the script">Aside</aside></div>',
});
</script>

<template>
  <Story
    name="Framed"
    :args="{ heading: 'In a frame' }"
    :play="
      async ({ canvas }) => {
        const frame = canvas.getByRole('region', { name: 'Frame of In a frame' });
        await expect(frame).toHaveTextContent('In a frame');
      }
    "
  />
  <Story
    name="Story decorators"
    :args="{ heading: 'Decorated story' }"
    :decorators="[
      withAside,
      () => ({ template: '<div><story /><p role=&quot;note&quot;>Written on the story</p></div>' }),
    ]"
    :play="
      async ({ canvas }) => {
        await expect(canvas.getByRole('note')).toHaveTextContent('Written on the story');
        await expect(canvas.getByRole('complementary')).toHaveTextContent('Aside');
      }
    "
  />
</template>
