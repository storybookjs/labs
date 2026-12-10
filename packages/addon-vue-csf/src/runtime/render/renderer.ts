import type { InjectionKey, ShallowRef, Slot } from 'vue';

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
    args: Record<string, unknown>;
    context: StoryContextLike;
  };
  template: ShallowRef<Slot | undefined>;
}

export const RENDERER: InjectionKey<RendererState> = Symbol('vue-csf:renderer');
