import { onBeforeUnmount } from 'vue';

import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

/** Values of the story on a canvas, used instead of the read mount's when `play` runs. */
export interface Canvas {
  /** Returns the `play` prop of the `<Story>` on the canvas. */
  play?: () => PlayFunctionLike | undefined;
  /** Returns the args the canvas renders the story with. */
  args?: () => Record<string, unknown>;
  /** Holds the args the canvas sends to Storybook from `start`, until `end` after `settle`. */
  hold?: { start: () => void; settle: () => void; end: () => void };
}
/** The values of each canvas, by canvas element. */
export const canvases: WeakMap<object, Canvas> = new WeakMap();

/** Sets a value on the story's canvas until the calling component unmounts. Call in `setup()`. */
export function setOnCanvas<Key extends keyof Canvas>(
  context: StoryContextLike,
  key: Key,
  value: NonNullable<Canvas[Key]>
): void {
  const element = context.canvasElement;
  if (!element) return;
  const canvas = canvases.get(element) ?? {};
  canvases.set(element, canvas);
  canvas[key] = value;
  onBeforeUnmount(() => {
    if (canvas[key] === value) delete canvas[key];
  });
}
