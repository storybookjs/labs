import preview from '#.storybook/preview';
import Card from './Card.vue';
import { rendersSlotArgs, slotArgs } from './slot-args.ts';

// The same story in CSF, rendered by `@storybook/vue3`'s default render: the reference for
// `SlotArgs.stories.vue`.
/** A card with a heading, a body and a footer. */
const meta = preview.meta({
  title: 'Slot args/CSF',
  component: Card,
  args: slotArgs,
  tags: ['autodocs'],
});

export const SlotArgs = meta.story({ name: 'Slot args', play: rendersSlotArgs });
