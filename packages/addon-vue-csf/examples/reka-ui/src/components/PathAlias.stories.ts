import preview from '#.storybook/preview';
import Card from '@/components/Card.vue';

// The same story in CSF: the reference for `PathAlias.stories.vue`.
/** A card imported through a path alias. */
const meta = preview.meta({
  title: 'Path alias/CSF',
  component: Card,
  tags: ['autodocs'],
});

export const Heading = meta.story({ args: { heading: 'Imported through @/' } });
