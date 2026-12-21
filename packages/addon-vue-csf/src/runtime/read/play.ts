import { AddonVueCsfError } from '../../shared/errors.ts';
import { canvases } from '../render/canvas.ts';
import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

function mountIsNotSupported(): never {
  throw new AddonVueCsfError(
    'the play function of a <Story> cannot call `mount`: the story is already mounted when it runs. Use `beforeEach` for what must run before the story is mounted.'
  );
}

export function playOnCanvas(readPlay: PlayFunctionLike): PlayFunctionLike {
  return async (context: StoryContextLike) => {
    const canvas = context.canvasElement ? canvases.get(context.canvasElement) : undefined;
    // Storybook creates a new context for each `step`: it needs the canvas args as well.
    const onCanvas = (given: StoryContextLike): StoryContextLike => ({
      ...given,
      ...(canvas?.args && { args: canvas.args() }),
      ...(given.step && {
        step: (label: string, run: PlayFunctionLike) =>
          given.step!(label, (inner) => run(onCanvas(inner))),
      }),
      mount: mountIsNotSupported,
    });
    // Storybook re-renders a playing story at once for each args update, and runs the loaders
    // again, which restore every spy: the args the script changes wait for `afterEach`.
    const hold = canvas?.hold;
    hold?.start();
    try {
      return await (canvas?.play?.() ?? readPlay)(onCanvas(context));
    } finally {
      hold?.settle();
    }
  };
}

/** Sends the args held while the play function ran, once Storybook queues a re-render. */
export function sendHeldArgs(context: StoryContextLike): void {
  const canvas = context.canvasElement ? canvases.get(context.canvasElement) : undefined;
  canvas?.hold?.end();
}
