import { h, type Slot, type Slots, type VNodeChild } from 'vue';

import type { RendererState } from './renderer.ts';
import { getSlotArgs } from './slots.ts';

/**
 * What the active `<Story>` renders: its `#template`; else, for `as-child`, its default slot as
 * is; else, when it has slots, the meta component with them; else the file's `<Template>`; else the
 * meta component. The meta component gets the args as props, and the slot args as slots.
 */
export function renderContent(
  slots: Slots,
  state: RendererState['props'],
  args: Record<string, unknown>,
  template: Slot | undefined
): VNodeChild {
  const { context, asChild, hasTemplate, contentSlots } = state;
  if (slots.template) return slots.template({ args, context });
  if (asChild) return slots.default?.();
  // Only the slots the file writes: Vue also makes a default slot of a comment alone.
  const forwarded = Object.fromEntries(
    Object.entries(slots).filter(([name]) => name !== 'template' && contentSlots.includes(name))
  ) as Record<string, Slot>;
  const component = context.component;
  if (!component) return forwarded.default?.() ?? template?.({ args, context }) ?? null;
  if (Object.keys(forwarded).length === 0) {
    if (template) return template({ args, context });
    if (hasTemplate) return null;
  }
  return h(component, args, { ...getSlotArgs(args, component), ...forwarded });
}
