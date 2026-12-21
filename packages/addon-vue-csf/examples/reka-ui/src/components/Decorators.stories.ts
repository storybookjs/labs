import { expect } from 'storybook/test';

import preview from '#.storybook/preview';
import Card from '@/components/Card.vue';
import { withNote } from '@/decorators.ts';

// The same story in CSF: the reference for `Decorators.stories.vue`. The templates of the decorator and of `Rendered` are compiled at build time too.
const meta = preview.meta({
  title: 'Decorators/CSF',
  component: Card,
  decorators: [
    (_, { args }) => ({
      setup: () => ({ args }),
      template: '<section :aria-label="`Frame of ${args.heading}`"><story /></section>',
    }),
  ],
});

export const Framed = meta.story({
  args: { heading: 'In a frame' },
  play: async ({ canvas }) => {
    const frame = canvas.getByRole('region', { name: 'Frame of In a frame' });
    await expect(frame).toHaveTextContent('In a frame');
  },
});

const withAside = () => ({
  template: '<div><story /><aside aria-label="Declared in the script">Aside</aside></div>',
});

export const StoryDecorators = meta.story({
  args: { heading: 'Decorated story' },
  decorators: [
    withAside,
    () => ({ template: '<div><story /><p role="note">Written on the story</p></div>' }),
  ],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('note')).toHaveTextContent('Written on the story');
    await expect(canvas.getByRole('complementary')).toHaveTextContent('Aside');
  },
});

export const Rendered = meta.story({
  args: { heading: 'From a template' },
  render: (args) => ({
    components: { Card },
    setup: () => ({ args }),
    template: '<Card v-bind="args">Rendered by the story</Card>',
  }),
  decorators: [withNote],
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Rendered by the story')).toBeVisible();
    await expect(canvas.getByRole('note')).toHaveTextContent('Decorated from a shared file');
  },
});
