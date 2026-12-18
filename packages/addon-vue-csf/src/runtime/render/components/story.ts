import { type Component, defineComponent, h, inject, type PropType, type Slot } from 'vue';

import { storyNameToExportName } from '../../../shared/export-name.ts';
import { setOnCanvas } from '../canvas.ts';
import { REGISTRY } from '../../read/registry.ts';
import { RENDERER } from '../renderer.ts';
import { getSlotArgs } from '../slots.ts';
import type { PlayFunctionLike } from '../../types.ts';

const storyProps = {
  name: String,
  exportName: String,
  extend: String,
  tags: Array as PropType<string[]>,
  asChild: { type: Boolean, default: undefined },
  args: Object as PropType<Record<string, unknown>>,
  play: Function as PropType<PlayFunctionLike>,
} as const;

/**
 * The `<Story>` component returned by `preview.meta()`. Records its props while the stories are read; otherwise renders its content when it is the active story.
 */
export const Story: Component = defineComponent({
  name: 'Story',
  inheritAttrs: false,
  props: storyProps,
  setup(props, { slots, attrs }) {
    const exportName = props.exportName ?? storyNameToExportName(props.name ?? '');

    const registry = inject(REGISTRY, null);
    if (registry) {
      registry.stories.set(exportName, { props: { ...props }, attrs: { ...attrs } });
      return () => null;
    }

    const renderer = inject(RENDERER, null);
    if (!renderer) return () => null;

    if (renderer.props.playExportName === exportName) {
      setOnCanvas(renderer.props.context, 'play', () => props.play);
    }

    if (renderer.props.chain.includes(exportName)) {
      renderer.liveArgs.set(exportName, () => props.args);
    }

    /**
     * Renders the first that applies:
     * 1. the `#template` slot;
     * 2. the default slot, with `as-child`;
     * 3. the meta component with the story's slots;
     * 4. the file's `<Template>`;
     * 5. the meta component alone.
     */
    return () => {
      const { context, asChild, hasTemplate, contentSlots, contentExportName, chain } =
        renderer.props;
      if (contentExportName !== exportName) return null;
      // A story of the chain later in the file has not given its args yet: it will, and this renders again.
      if (!chain.every((name) => renderer.liveArgs.has(name))) return null;

      const args = renderer.args.value;
      const template = renderer.template.value;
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
    };
  },
});
