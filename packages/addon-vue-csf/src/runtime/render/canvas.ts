import { onBeforeUnmount } from 'vue';

import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

/** The play function of the instance on each canvas, read when the play function runs. */
export const livePlays: WeakMap<object, () => PlayFunctionLike | undefined> = new WeakMap();

/** Registers the play function of the instance on a canvas, until it unmounts. Call in `setup()`. */
export function setLivePlay(
  context: StoryContextLike,
  play: () => PlayFunctionLike | undefined
): void {
  const canvas = context.canvasElement;
  if (!canvas) return;
  livePlays.set(canvas, play);
  onBeforeUnmount(() => {
    if (livePlays.get(canvas) === play) livePlays.delete(canvas);
  });
}
