import type { Component } from 'vue';

import type { StaticStory } from '../shared/static-story.ts';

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

export type { RenderKind, StaticStory } from '../shared/static-story.ts';

/** What the compiler reads from a stories file without running it. */
export interface StaticInfo {
  /** Name of the stories file, for error messages. */
  filename?: string;
  /** Import path of the stories file, as in the `parameters.fileName` of its stories. */
  importPath?: string;
  /** The file's `<Story>` components, in template order. */
  stories: StaticStory[];
}

/** The parts of a Storybook meta that the runtime reads and updates. */
export interface MetaLike {
  input?: Annotations;
  preview?: { input?: Annotations; composed?: Annotations };
}
