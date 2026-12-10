import {
  RESET_STORY_ARGS,
  STORY_ARGS_UPDATED,
  UPDATE_STORY_ARGS,
} from 'storybook/internal/core-events';
import { addons } from 'storybook/internal/preview-api';
import {
  type Component,
  computed,
  defineComponent,
  h,
  nextTick,
  onBeforeUnmount,
  type PropType,
  provide,
  shallowReactive,
  shallowRef,
  watch,
} from 'vue';

import { setOnCanvas } from '../canvas.ts';
import { RENDERER, type RendererState } from '../renderer.ts';
import { type LiveArgsState, mergeLiveArgs, type MergeLiveArgsOptions } from '../live-args.ts';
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
    chain: { type: Array as PropType<string[]>, default: () => [] },
    readKeys: { type: Array as PropType<string[]>, default: () => [] },
    metaArgs: { type: Object as PropType<Record<string, unknown>>, default: () => ({}) },
    // The story context has no `argTypes`: these are the ones written in the annotations.
    argTypes: { type: Object as PropType<MergeLiveArgsOptions['argTypes']>, default: () => ({}) },
    args: { type: Object as PropType<Record<string, unknown>>, required: true },
    context: { type: Object as PropType<StoryContextLike>, required: true },
  },
  setup(props) {
    const liveArgs: RendererState['liveArgs'] = shallowReactive(new Map());
    const state: LiveArgsState = new Map();
    const resetKeys = new Set<string>();
    const merged = computed(() => {
      // Until every story of the chain has given its args, the ones of Storybook stand.
      if (!props.chain.every((name) => liveArgs.has(name))) return { args: props.args, send: {} };
      // The nearest story of the chain that sets an arg wins: it is spread last.
      const live = Object.assign(
        {},
        ...[...props.chain].reverse().map((exportName) => liveArgs.get(exportName)?.())
      );
      return mergeLiveArgs({
        storeArgs: props.args,
        initialArgs: props.context.initialArgs,
        liveArgs: live,
        readKeys: new Set(props.readKeys),
        metaArgs: props.metaArgs,
        argTypes: props.argTypes,
        globals: props.context.globals,
        resetKeys,
        state,
      });
    });
    const args = computed(() => merged.value.args);
    provide(RENDERER, { props, template: shallowRef(), liveArgs, args });
    setOnCanvas(props.context, 'args', () => args.value);

    // Plain data the script changed is sent to Storybook, so Controls show it.
    watch(
      () => merged.value.send,
      (updatedArgs) => {
        const storyId = props.context.id;
        if (storyId && Object.keys(updatedArgs).length > 0 && addons.hasChannel()) {
          addons.getChannel().emit(UPDATE_STORY_ARGS, { storyId, updatedArgs });
        }
      },
      { immediate: true, flush: 'post' }
    );
    // "Reset controls" and an edit back to the first value look the same in the args: the event
    // tells them apart.
    if (addons.hasChannel()) {
      const channel = addons.getChannel();
      const isThisStory = ({ storyId }: { storyId: string }) => storyId === props.context.id;
      const onReset = (event: { storyId: string; argNames?: string[] }) => {
        if (!isThisStory(event)) return;
        for (const key of event.argNames ?? state.keys()) resetKeys.add(key);
      };
      // Core has applied the reset: the args it did not change are not waiting for one any more.
      const onUpdated = (event: { storyId: string }) => {
        if (isThisStory(event)) void nextTick(() => resetKeys.clear());
      };
      channel.on(RESET_STORY_ARGS, onReset);
      channel.on(STORY_ARGS_UPDATED, onUpdated);
      onBeforeUnmount(() => {
        channel.off(RESET_STORY_ARGS, onReset);
        channel.off(STORY_ARGS_UPDATED, onUpdated);
      });
    }
    return () => h(props.component);
  },
});
