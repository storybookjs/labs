import type { Component } from 'vue';

export type Annotations = Record<string, unknown>;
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

/** What the compiler knows statically about each `<Story>`, in template order. */
export interface StaticStory {
  exportName: string;
  name?: string;
  /** Export name of the story this one extends. */
  extend?: string;
  asChild?: boolean;
  /** Slots written on the `<Story>`. */
  slots: string[];
}

/** What the compiler knows statically about a stories file. */
export interface StaticInfo {
  /** The stories file's name, for error messages. */
  filename?: string;
  /** Whether the file has a `<Template>`, wherever it is in the template. */
  hasTemplate?: boolean;
  stories: StaticStory[];
}

export interface MetaLike {
  input?: Annotations;
  preview?: { input?: Annotations; composed?: Annotations };
}
