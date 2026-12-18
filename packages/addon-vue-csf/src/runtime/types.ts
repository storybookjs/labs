import type { Component } from 'vue';

export type Annotations = Record<string, unknown>;
/** The parts of Storybook's story context that the runtime uses. */
export type StoryContextLike = Record<string, unknown> & {
  id?: string;
  args?: Record<string, unknown>;
  initialArgs?: Record<string, unknown>;
  component?: Component;
  canvasElement?: object;
  globals?: Record<string, unknown>;
  step?: (label: string, play: PlayFunctionLike) => unknown;
};
export type PlayFunctionLike = (context: StoryContextLike) => unknown;

/** What the compiler reads from a `<Story>` without running the file. */
export interface StaticStory {
  exportName: string;
  name?: string;
  /** Export name of the story this one extends. */
  extend?: string;
  /** Whether the story renders its default slot as is (`as-child`). */
  asChild?: boolean;
  /** Names of the slots written on the `<Story>`. */
  slots: string[];
}

/** What the compiler reads from a stories file without running it. */
export interface StaticInfo {
  /** Name of the stories file, for error messages. */
  filename?: string;
  /** Whether the file has a `<Template>`. */
  hasTemplate?: boolean;
  /** The file's `<Story>` components, in template order. */
  stories: StaticStory[];
}

/** The parts of a Storybook meta that the runtime reads and updates. */
export interface MetaLike {
  input?: Annotations;
  preview?: { input?: Annotations; composed?: Annotations };
}
