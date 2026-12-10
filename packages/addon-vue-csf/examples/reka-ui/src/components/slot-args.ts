import { expect } from 'storybook/test';

/** The shared args of `SlotArgs.stories.vue` and `SlotArgs.stories.ts`. */
export const slotArgs = {
  heading: 'Plan',
  default: 'Body from args',
  footer: 'Footer from args',
};

/** What both formats must render for `slotArgs`: written once, run by both. */
export async function rendersSlotArgs({
  canvasElement,
  footer = 'Footer from args',
}: {
  canvasElement: HTMLElement;
  footer?: string;
}) {
  const section = canvasElement.querySelector('section')!;
  await expect(section.querySelector('h2')).toHaveTextContent('Plan');
  await expect(section.querySelector('main')).toHaveTextContent('Body from args');
  await expect(section.querySelector('footer')).toHaveTextContent(footer);
  // Like `@storybook/vue3`'s default render, the slot args are passed as props too, so they fall
  // through as attributes of the root element.
  await expect(section).toHaveAttribute('default', 'Body from args');
  // Logged so the two formats can be compared by eye too.
  console.log('slot-args markup', section.outerHTML);
}
