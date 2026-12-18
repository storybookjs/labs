import { canvases } from '../render/canvas.ts';
import type { PlayFunctionLike, StoryContextLike } from '../types.ts';

function mountIsNotSupported(): never {
  throw new Error(
    '[@storybook/addon-vue-csf] the play function of a <Story> cannot call `mount`: the story is already mounted when it runs. Use `beforeEach` for what must run before the story is mounted.'
  );
}

export function playOnCanvas(readPlay: PlayFunctionLike): PlayFunctionLike {
  return (context: StoryContextLike) => {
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
    return (canvas?.play?.() ?? readPlay)(onCanvas(context));
  };
}
