import type { ComputedRef, InjectionKey, ShallowRef, Slot } from 'vue';

import type { StoryContextLike } from '../types.ts';

/** What the container gives to the `<Story>` and `<Template>` of a story on screen. */
export interface RendererState {
  props: {
    exportName: string;
    contentExportName: string;
    playExportName?: string;
    asChild: boolean;
    /** The slots written on the `<Story>` that holds the content. */
    contentSlots: string[];
    hasTemplate: boolean;
    /** The stories whose args make the ones of the story: itself, then the ones it extends. */
    chain: string[];
    readKeys: string[];
    metaArgs: Record<string, unknown>;
    args: Record<string, unknown>;
    context: StoryContextLike;
  };
  template: ShallowRef<Slot | undefined>;
  /** The `args` of the `<Story>` components on the canvas, by export name. */
  liveArgs: Map<string, () => Record<string, unknown> | undefined>;
  /** The args the canvas renders the story with. */
  args: ComputedRef<Record<string, unknown>>;
}

export const RENDERER: InjectionKey<RendererState> = Symbol('vue-csf:renderer');
