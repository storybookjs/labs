import { type Component, defineComponent, inject, type PropType } from 'vue';

import { storyNameToExportName } from '../../../shared/export-name.ts';
import { setOnCanvas } from '../canvas.ts';
import { REGISTRY } from '../../read/registry.ts';
import { renderContent } from '../content.ts';
import { RENDERER } from '../renderer.ts';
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
 * `<Story>` returned by preview.meta
 * In the read mount, it registers its props and renders nothing.
 * In a story, it gives its `args` to the canvas and renders only when it holds the active story's content.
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
      const state = renderer.props;
      if (state.contentExportName !== exportName) return null;
      // A story of the chain later in the file has not given its args yet: it will, and this
      // renders again.
      if (!state.chain.every((name) => renderer.liveArgs.has(name))) return null;
      return renderContent(slots, state, renderer.args.value, renderer.template.value);
    };
  },
});
