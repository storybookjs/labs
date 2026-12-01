import { AsyncLocalStorage } from 'node:async_hooks';

const PLUGIN_CONTEXT = new AsyncLocalStorage<true>();

/**
 * Whether the caller runs inside the Storybook instance started by the Vite plugin.
 * Only reliable while Storybook loads its config (plugin factories, `config`, `configResolved`);
 * request-time hooks such as `transform` may run outside that async context.
 */
export function isRunningInVitePlugin(): boolean {
  return PLUGIN_CONTEXT.getStore() === true;
}

export function withPluginContext<T>(fn: () => Promise<T>): Promise<T> {
  return PLUGIN_CONTEXT.run(true, fn);
}
