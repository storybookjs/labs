import { h, type Slot, type Slots, type VNodeChild } from 'vue';

import type { RendererState } from './renderer.ts';
import { getSlotArgs } from './slots.ts';

/**
 * What the active `<Story>` renders: its `#template`; else, for `as-child`, its default slot as
 * is; else the meta component with the args as props and, as slots, the slot args overridden by the
 * `<Story>`'s own slots; else the file's `<Template>`; else the meta component with the args.
 */
export function renderContent(
  slots: Slots,
  state: RendererState['props'],
  template: Slot | undefined
): VNodeChild {
  const { args, context, asChild, hasTemplate, contentSlots } = state;
  if (slots.template) return slots.template({ args, context });
  if (asChild) return slots.default?.();
  // Only the slots the file writes: Vue also makes a default slot of a comment alone.
  const forwarded = Object.fromEntries(
    Object.entries(slots).filter(([name]) => name !== 'template' && contentSlots.includes(name))
  ) as Record<string, Slot>;
  const component = context.component;
  if (!component) return slots.default?.() ?? template?.({ args, context }) ?? null;
  const slotArgs = getSlotArgs(args, component);
  if (Object.keys(forwarded).length > 0 || Object.keys(slotArgs).length > 0) {
    return h(component, args, { ...slotArgs, ...forwarded });
  }
  if (template) return template({ args, context });
  // A `<Template>` later in the file has not registered yet: it will, and this renders again.
  if (hasTemplate) return null;
  return h(component, args);
}
