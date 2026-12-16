import type { App } from 'vue';

import { VueCsfExtractionError } from '../errors.ts';

type SetupFunction = (app: App, storyContext?: unknown) => unknown;

/** Runs the preview's `setup()` functions on the app of the read mount, and waits for them. */
export async function runSetupFunctions(app: App, filename: string | undefined): Promise<void> {
  const functions = (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<SetupFunction> })
    .PLUGINS_SETUP_FUNCTIONS;
  try {
    // The read mount runs outside of any story: there is no story context to pass.
    await Promise.all([...(functions ?? [])].map((fn) => fn(app)));
  } catch (error) {
    throw new VueCsfExtractionError(
      filename,
      error,
      'A `setup()` function of the preview failed. It is also called while the stories are read, outside of any story: its second argument, the story context, is `undefined` then.'
    );
  }
}
