import { type Component, defineComponent, inject } from 'vue';

import { RENDERER } from '../renderer.ts';

/**
 * `<Template>`: the template of every story in the file that has no `#template` of its own.
 */
export const Template: Component = defineComponent({
  name: 'Template',
  setup(_, { slots }) {
    const renderer = inject(RENDERER, null);
    // Reads the slot when called: a conditional slot can change after this runs.
    if (renderer) renderer.template.value = (props) => slots.default?.(props) ?? [];
    return () => null;
  },
});
