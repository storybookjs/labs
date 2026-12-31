import { combineParameters } from 'storybook/internal/preview-api';
import type { App } from 'vue';

import type { StoriesReadInfo } from '../../shared/stories-read-info.ts';
import { VueCsfExtractionError } from '../errors.ts';
import type { Annotations, MetaLike, StaticInfo } from '../types.ts';

type SetupFunction = (app: App, storyContext?: unknown, readInfo?: StoriesReadInfo) => unknown;

/** Runs the preview's `setup()` functions on the read mount's app. */
export async function runSetupFunctions(
  app: App,
  info: StaticInfo,
  meta?: MetaLike
): Promise<void> {
  const functions = (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<SetupFunction> })
    .PLUGINS_SETUP_FUNCTIONS;
  const readInfo: StoriesReadInfo = {
    fileName: info.importPath,
    parameters: combineParameters(
      (meta?.preview?.composed ?? meta?.preview?.input)?.parameters as Annotations | undefined,
      // As core does for the parameters of a story.
      { fileName: info.importPath, ...(meta?.input?.parameters as Annotations | undefined) }
    ),
  };
  try {
    // The read mount runs outside of any story. The story context stays `undefined`, as setup functions test it: what is known of the file goes in an argument of its own.
    await Promise.all([...(functions ?? [])].map((fn) => fn(app, undefined, readInfo)));
  } catch (error) {
    throw new VueCsfExtractionError(
      info.filename,
      error,
      'A `setup()` function of the preview failed. It is also called while the stories are read, outside of any story: its second argument, the story context, is `undefined` then, and its third argument has the `fileName` and `parameters` of the stories file.'
    );
  }
}
