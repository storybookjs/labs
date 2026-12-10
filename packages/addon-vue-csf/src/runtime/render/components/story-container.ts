import { type Component, defineComponent, h, type PropType, provide, shallowRef } from 'vue';

import { RENDERER } from '../renderer.ts';
import type { StoryContextLike } from '../../types.ts';

/**
 * Renders the stories component for one story. It provides the active story, its args and its
 * context to the `<Story>` components.
 */
export const StoryContainer: Component = defineComponent({
  name: 'VueCsfStoryContainer',
  props: {
    component: { type: [Object, Function] as PropType<Component>, required: true },
    exportName: { type: String, required: true },
    contentExportName: { type: String, required: true },
    playExportName: String,
    asChild: Boolean,
    contentSlots: { type: Array as PropType<string[]>, default: () => [] },
    hasTemplate: Boolean,
    args: { type: Object as PropType<Record<string, unknown>>, required: true },
    context: { type: Object as PropType<StoryContextLike>, required: true },
  },
  setup(props) {
    provide(RENDERER, { props, template: shallowRef() });
    return () => h(props.component);
  },
});
