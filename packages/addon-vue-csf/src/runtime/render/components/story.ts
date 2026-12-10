import { type Component, defineComponent, inject, type PropType } from 'vue';

import { storyNameToExportName } from '../../../shared/export-name.ts';
import { setLivePlay } from '../canvas.ts';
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
 * `<Story>`. In the read mount, it registers its props and renders nothing (it never calls its
 * slots). In a story, it renders only when it holds the active story's content.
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
      setLivePlay(renderer.props.context, () => props.play);
    }

    return () => {
      const state = renderer.props;
      if (state.contentExportName !== exportName) return null;
      return renderContent(slots, state, renderer.template.value);
    };
  },
});
