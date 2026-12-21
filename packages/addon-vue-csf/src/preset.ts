import type {
  DocgenProviderDescriptor,
  Indexer,
  Options,
  StoryDocsProvider,
} from 'storybook/internal/types';
import type { InlineConfig, Plugin } from 'vite';

import {
  createVueCsfStoryDocsProvider,
  DOCGEN_WORKER,
  type SnippetHook,
} from './docgen/story-docs.ts';
import { createVueCsfIndexer } from './indexer.ts';
import {
  CSF_PLUGIN_NAME,
  vueCsfPlugin,
  type VueCsfTemplateCompilationOptions,
} from './plugins/vite.ts';

async function flattenPlugins(plugins: unknown): Promise<unknown[]> {
  const value = await plugins;
  return Array.isArray(value) ? (await Promise.all(value.map(flattenPlugins))).flat() : [value];
}

/** Options of the addon in `main.ts`: `addons: [{ name: '@storybook/addon-vue-csf', options }]`. */
export interface VueCsfAddonOptions {
  /**
   * Enable the runtime compiler and use Vue's runtime-only build.
   *
   * @default true
   */
  runtimeCompiler?: boolean;
  /**
   * What is compiled with `runtimeCompiler: false`. Enabling this makes all `template` strings in the components compiled at build time.
   *
   * @default false
   */
  templateCompilation?: false | VueCsfTemplateCompilationOptions;
  /**
   * Adjusts or replaces each story's snippet (e.g. drops the import of an auto-imported component). Runs in the main process, where story snippets are built.
   *
   * A snippet that updates with the controls keeps doing so when the change falls between two args: it is carried over to the snippet's template. Otherwise the hook runs on each code part between the args of the template; if these no longer give the changed snippet, e.g. when a change spans an arg, the snippet stops updating with the controls and a warning is logged. Args the controls change are printed again without the hook.
   */
  snippet?: SnippetHook;
}

// The plugin of `@storybook/vue3-vite` that aliases `vue` to its build with the runtime compiler.
const VUE_RUNTIME_COMPILER_PLUGIN = 'storybook:vue-template-compilation';

export const viteFinal = async (
  config: InlineConfig,
  { runtimeCompiler = true, templateCompilation }: Options & VueCsfAddonOptions
): Promise<InlineConfig> => {
  const plugins = ((await flattenPlugins(config.plugins ?? [])).filter(Boolean) as Plugin[]).filter(
    (plugin) => runtimeCompiler || plugin.name !== VUE_RUNTIME_COMPILER_PLUGIN
  );
  if (!plugins.some((plugin) => plugin.name === CSF_PLUGIN_NAME)) {
    plugins.push(...vueCsfPlugin({ runtimeCompiler, templateCompilation }));
  }
  return { ...config, plugins };
};

export const experimental_indexers = async (existing: Indexer[] = []): Promise<Indexer[]> => [
  createVueCsfIndexer(),
  ...existing,
];

export const experimental_docgenProvider = async (
  existing: DocgenProviderDescriptor[] = []
): Promise<DocgenProviderDescriptor[]> => [...existing, { moduleSpecifier: DOCGEN_WORKER }];

export const experimental_storyDocsProvider = async (
  nextStoryDocs: StoryDocsProvider,
  options: Options & VueCsfAddonOptions
): Promise<StoryDocsProvider> =>
  createVueCsfStoryDocsProvider(options.snippet)(nextStoryDocs, options);
