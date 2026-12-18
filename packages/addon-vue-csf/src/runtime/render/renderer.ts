import type { ComputedRef, InjectionKey, ShallowRef, Slot } from 'vue';

import type { StoryContextLike } from '../types.ts';

/** State that `StoryContainer` provides to the `<Story>` and `<Template>` components. */
export interface RendererState {
  /** Props of `StoryContainer`. */
  props: {
    exportName: string;
    /** Export name of the `<Story>` whose content is rendered. */
    contentExportName: string;
    /** Export name of the `<Story>` whose `play` is used. */
    playExportName?: string;
    asChild: boolean;
    /** Names of the slots written on the `<Story>` that holds the content. */
    contentSlots: string[];
    hasTemplate: boolean;
    /** Export names of this story and the stories it extends, nearest first. */
    chain: string[];
    readKeys: string[];
    metaArgs: Record<string, unknown>;
    args: Record<string, unknown>;
    context: StoryContextLike;
  };
  /** Default slot of the file's `<Template>`, once it is set up. */
  template: ShallowRef<Slot | undefined>;
  /** Getters of the `args` prop of each `<Story>` on the canvas, by export name. */
  liveArgs: Map<string, () => Record<string, unknown> | undefined>;
  /** Args the canvas renders the story with. */
  args: ComputedRef<Record<string, unknown>>;
}

export const RENDERER: InjectionKey<RendererState> = Symbol('vue-csf:renderer');
