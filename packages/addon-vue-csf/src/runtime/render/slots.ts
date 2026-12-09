import { camelize, type Component, type Slot } from 'vue';

/**
 * The args that are slots, as slot functions: every arg that is neither a prop the component
 * declares nor an `on*` listener. This is the rule of the default `render` of `@storybook/vue3`
 * (its `getSlots`, which is not exported).
 */
export function getSlotArgs(
  args: Record<string, unknown>,
  component: Component | undefined
): Record<string, Slot> {
  const runtimeProps = (component as { props?: string[] | Record<string, unknown> } | undefined)
    ?.props;
  const declaredProps = new Set(
    (Array.isArray(runtimeProps) ? runtimeProps : Object.keys(runtimeProps ?? {})).map(camelize)
  );
  const isSlot = (key: string) => !declaredProps.has(key) && !/^on[A-Z]/.test(key);
  return Object.fromEntries(
    Object.entries(args)
      .filter(([key]) => isSlot(key))
      .map(([key, value]) => [key, typeof value === 'function' ? value : () => value])
  ) as Record<string, Slot>;
}
