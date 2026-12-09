import { type Component, createApp, h } from 'vue';

import { VueCsfExtractionError } from '../errors.ts';
import type { StaticInfo } from '../types.ts';
import { REGISTRY, type Registry } from './registry.ts';
import { runSetupFunctions } from './setup-functions.ts';

/**
 * Mounts the stories component on a detached element, with Vue warnings silenced, and returns
 * what its `<Story>` components registered.
 */
export async function mountStories(component: Component, info: StaticInfo): Promise<Registry> {
  const registry: Registry = { stories: new Map() };
  let failure: { error: unknown } | undefined;
  const app = createApp({ render: () => h(component) });
  app.provide(REGISTRY, registry);
  await runSetupFunctions(app, info.filename);
  // After the setup functions, which may set their own handlers.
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
