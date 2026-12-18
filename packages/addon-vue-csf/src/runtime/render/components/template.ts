import { type Component, defineComponent, inject } from 'vue';

import { RENDERER } from '../renderer.ts';

/**
 * The `<Template>` component returned by `preview.meta()`. Renders the stories without a `#template` slot.
 */
export const Template: Component = defineComponent({
  name: 'Template',
  setup(_, { slots }) {
    const renderer = inject(RENDERER, null);
    // Read `slots.default` on each call: a conditional slot can change after setup.
    if (renderer) renderer.template.value = (props) => slots.default?.(props) ?? [];
    return () => null;
  },
});
