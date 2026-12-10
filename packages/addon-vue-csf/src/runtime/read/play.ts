import { livePlays } from '../render/canvas.ts';
import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

function mountIsNotSupported(): never {
  throw new Error(
    '[@storybook/addon-vue-csf] the play function of a <Story> cannot call `mount`: the story is already mounted when it runs. Use `beforeEach` for what must run before the story is mounted.'
  );
}

/**
 * The `play` of a story: the play function of the instance on its canvas, or the one of the read
 * mount when there is none. Like Svelte CSF, it does not take `mount` from core, so the story is
 * mounted before it runs.
 */
export function playOnCanvas(readPlay: PlayFunctionLike): PlayFunctionLike {
  return (context: StoryContextLike) => {
    const play = (context.canvasElement && livePlays.get(context.canvasElement)?.()) || readPlay;
    return play({ ...context, mount: mountIsNotSupported });
  };
}
