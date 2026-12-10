import { onBeforeUnmount } from 'vue';

import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

/** What the instance on each canvas has of its own, read when the play function runs. */
export interface Canvas {
  play?: () => PlayFunctionLike | undefined;
  args?: () => Record<string, unknown>;
}
export const canvases: WeakMap<object, Canvas> = new WeakMap();

/** Registers a part of the instance on a canvas, until it unmounts. Call in `setup()`. */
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
