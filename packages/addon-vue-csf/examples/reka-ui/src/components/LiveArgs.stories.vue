<script lang="ts">
import { ref } from 'vue';

// Module state, in a plain `<script>`: one copy for the whole file, shared by the meta and every
// instance of the stories component. The meta can use it, as it runs at module level.
const labels = { clicks: 'Clicks', total: 'Total' };
const total = ref(0);
</script>

<script setup lang="ts">
import { expect, fn, waitFor } from 'storybook/test';
import type { StoryContext } from '@storybook/addon-vue-csf';

import preview from '#.storybook/preview';
import Counter from './Counter.vue';

/** Args set from script state: the story on screen renders with its own. */
const { Story } = preview.meta({
  title: 'Live args',
  component: Counter,
  args: { label: labels.clicks, count: 0 },
});

// State of one instance of the stories component: the story on screen has its own.
const count = ref(0);

// The `onClick` in the args is the one of the instance on screen, so clicking increments the
// `count` it shows; and `count` stays reactive in the args.
const clickTwice = async ({ canvas, userEvent }: StoryContext<typeof Story>) => {
  const button = canvas.getByRole('button');
  await expect(button).toHaveTextContent('Clicks: 0');
  await userEvent.click(button);
  await waitFor(() => expect(button).toHaveTextContent('Clicks: 1'));
  await userEvent.click(button);
  await waitFor(() => expect(button).toHaveTextContent('Clicks: 2'));
  await expect(count.value).toBe(2);
};

// A spy written in the template is a new one at each render: the args keep one spy that calls the
// latest, so its calls add up.
const clickSpyTwice = async ({ args, canvas, userEvent }: StoryContext<typeof Story>) => {
  const button = canvas.getByRole('button');
  await userEvent.click(button);
  await waitFor(() => expect(button).toHaveTextContent('Clicks: 1'));
  await userEvent.click(button);
  await waitFor(() => expect(button).toHaveTextContent('Clicks: 2'));
  await expect(args.onClick).toHaveBeenCalledTimes(2);
};

// Module state works the same way. It is shared by every story of the file, so the play function
// starts from what it shows.
const clickOnce = async ({ canvas, userEvent }: StoryContext<typeof Story>) => {
  const button = canvas.getByRole('button');
  const before = total.value;
  await expect(button).toHaveTextContent(`Total: ${before}`);
  await userEvent.click(button);
  await waitFor(() => expect(button).toHaveTextContent(`Total: ${before + 1}`));
};
</script>

<template>
  <!-- Clicking increments the count shown, through the `onClick` passed in the args. -->
  <Story name="Click count" :args="{ count, onClick: () => count++ }" :play="clickTwice" />
  <!-- The same with a spy, which the play function reads in the args. -->
  <Story name="Spy" :args="{ count, onClick: fn(() => count++) }" :play="clickSpyTwice" />
  <!-- The same with the module state of the plain `<script>`. -->
  <Story
    name="Module state"
    :args="{ label: labels.total, count: total, onClick: () => total++ }"
    :play="clickOnce"
  />
</template>
