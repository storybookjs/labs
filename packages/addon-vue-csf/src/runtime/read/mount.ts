import { type Component, createApp, h } from 'vue';

import { VueCsfExtractionError } from '../errors.ts';
import type { MetaLike, StaticInfo } from '../types.ts';
import { REGISTRY, type Registry } from './registry.ts';
import { runSetupFunctions } from './setup-functions.ts';

/**
 * Mounts the stories component off-screen and returns what its `<Story>` components registered.
 *
 * @throws {@link VueCsfExtractionError} on the first error.
 */
export async function mountStories(
  component: Component,
  info: StaticInfo,
  meta?: MetaLike
): Promise<Registry> {
  const registry: Registry = { stories: new Map() };
  let failure: { error: unknown } | undefined;
  const app = createApp({ render: () => h(component) });
  app.provide(REGISTRY, registry);
  await runSetupFunctions(app, info, meta);

  app.config.warnHandler = () => {};
  app.config.errorHandler = (error) => {
    failure ??= { error };
  };
  let mounted = false;
  try {
    app.mount(document.createElement('div'));
    mounted = true;
  } catch (error) {
    failure ??= { error };
  } finally {
    if (mounted) app.unmount();
  }
  if (failure) throw new VueCsfExtractionError(info.filename, failure.error);
  return registry;
}
