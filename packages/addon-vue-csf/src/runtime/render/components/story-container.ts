import { serialize } from 'ohash';
import {
  RESET_STORY_ARGS,
  STORY_ARGS_UPDATED,
  STORY_FINISHED,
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
import {
  type LiveArgsState,
  type LiveSpies,
  mergeLiveArgs,
  type MergeLiveArgsOptions,
} from '../live-args.ts';
import type { RenderKind, StoryContextLike } from '../../types.ts';

/** Renders a stories file's component for one story, and sends the args it changes to Controls. */
export const StoryContainer: Component = defineComponent({
  name: 'VueCsfStoryContainer',
  props: {
    component: { type: [Object, Function] as PropType<Component>, required: true },
    exportName: { type: String, required: true },
    contentExportName: { type: String, required: true },
    playExportName: String,
    render: { type: String as PropType<RenderKind>, required: true },
    forwardedSlots: { type: Array as PropType<string[]>, default: () => [] },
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
    const spies: LiveSpies = new Map();
    const resetKeys = new Set<string>();
    const merged = computed(() => {
      // Use Storybook's args until every story of the chain has registered its live args.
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
        spies,
      });
    });
    const args = computed(() => merged.value.args);
    provide(RENDERER, { props, template: shallowRef(), liveArgs, args });
    setOnCanvas(props.context, 'args', () => args.value);

    // Plain data the script changed is sent to Storybook, so Controls show it.
    const send = (updatedArgs: Record<string, unknown>) => {
      const storyId = props.context.id;
      if (storyId && Object.keys(updatedArgs).length > 0 && addons.hasChannel()) {
        addons.getChannel().emit(UPDATE_STORY_ARGS, { storyId, updatedArgs });
      }
    };
    // The args held while the play function runs, the last value of each.
    let held: Record<string, unknown> | undefined;
    let playing = false;
    watch(
      () => merged.value.send,
      (updatedArgs) => (held ? Object.assign(held, updatedArgs) : send(updatedArgs)),
      { immediate: true, flush: 'post' }
    );
    const end = () => {
      if (playing || !held) return;
      // A value Controls changed meanwhile is not the one to send any more.
      const updatedArgs = Object.fromEntries(
        Object.entries(held).filter(([key, value]) => state.get(key)?.sent === serialize(value))
      );
      held = undefined;
      send(updatedArgs);
    };
    setOnCanvas(props.context, 'hold', {
      start: () => {
        held ??= {};
        playing = true;
      },
      settle: () => {
        playing = false;
      },
      end,
    });
    onBeforeUnmount(() => {
      held = undefined;
    });
    // "Reset controls" and an edit back to the first value look the same in the args: the event tells them apart.
    if (addons.hasChannel()) {
      const channel = addons.getChannel();
      const isThisStory = ({ storyId }: { storyId: string }) => storyId === props.context.id;
      const onReset = (event: { storyId: string; argNames?: string[] }) => {
        if (!isThisStory(event)) return;
        for (const key of event.argNames ?? state.keys()) resetKeys.add(key);
      };
      // Storybook has applied the reset: the args it did not change no longer wait for one.
      const onUpdated = (event: { storyId: string }) => {
        if (isThisStory(event)) void nextTick(() => resetKeys.clear());
      };
      // A play function that throws skips `afterEach`: the held args go when the story finishes.
      const onFinished = (event: { storyId: string }) => {
        if (isThisStory(event)) end();
      };
      channel.on(RESET_STORY_ARGS, onReset);
      channel.on(STORY_ARGS_UPDATED, onUpdated);
      channel.on(STORY_FINISHED, onFinished);
      onBeforeUnmount(() => {
        channel.off(RESET_STORY_ARGS, onReset);
        channel.off(STORY_ARGS_UPDATED, onUpdated);
        channel.off(STORY_FINISHED, onFinished);
      });
    }
    return () => h(props.component);
  },
});
