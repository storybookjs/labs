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

    return () => {
      const { context, render, forwardedSlots, contentExportName, chain } = renderer.props;
      if (contentExportName !== exportName) return null;
      // A story of the chain later in the file has not given its args yet: it will, and this renders again.
      if (!chain.every((name) => renderer.liveArgs.has(name))) return null;

      const args = renderer.args.value;
      // Unset until the file's `<Template>` sets up, which renders this again.
      const template = renderer.template.value;
      const component = context.component;
      switch (render) {
        case 'template':
          return slots.template?.({ args, context }) ?? null;
        case 'asChild':
          return slots.default?.() ?? null;
        case 'slots': {
          // Only the slots the file writes: Vue also makes a default slot of a comment alone.
          const forwarded = Object.fromEntries(
            Object.entries(slots).filter(([name]) => forwardedSlots.includes(name))
          ) as Record<string, Slot>;
          // Without a component to take them, the default slot renders alone; named slots cannot.
          if (!component) return forwarded.default?.() ?? template?.({ args, context }) ?? null;
          return h(component, args, { ...getSlotArgs(args, component), ...forwarded });
        }
        case 'fileTemplate':
          return template?.({ args, context }) ?? null;
        case 'component':
          return component ? h(component, args, getSlotArgs(args, component)) : null;
      }
    };
  },
});
