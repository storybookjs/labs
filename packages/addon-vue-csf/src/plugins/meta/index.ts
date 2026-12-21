import type { UnpluginOptions } from 'unplugin';

import { VueCsfError } from '../../compiler-shared/errors.ts';
import { previewProxyId } from '../modules/compiler/preview-proxy.ts';
import type { VueCsfPluginContext } from '../shared/context.ts';
import { META_PLUGIN_NAME } from '../shared/names.ts';
import { moveVueCsfMeta } from './compiler/move-meta.ts';

type Resolve = (source: string, importer?: string) => Promise<{ id: string } | null | undefined>;

/**
 * Resolves an import with the bundler's `this.resolve`.
 *
 * @throws When the bundler is not Vite or Rollup.
 */
async function resolveImport(
  pluginContext: unknown,
  source: string,
  importer: string
): Promise<string | undefined> {
  const resolve = (pluginContext as { resolve?: Resolve } | undefined)?.resolve;
  if (typeof resolve !== 'function') {
    throw new VueCsfError(
      importer,
      'this bundler cannot resolve imports from a plugin; `.stories.vue` files need Vite'
    );
  }
  return (await resolve.call(pluginContext, source, importer))?.id;
}

/** Creates the plugin that moves `preview.meta()` out of `<script setup>`. */
export function metaPlugin(context: VueCsfPluginContext): UnpluginOptions {
  return {
    name: META_PLUGIN_NAME,
    enforce: 'pre',
    transform: {
      filter: { id: /\.vue$/ },
      async handler(code, id) {
        // Only the stories file itself, not its sub-modules: the Vue plugin parses the blocks from the code this returns.
        if (!context.isStoriesFile(id)) return undefined;
        const analysis = await context.analyze(id, code);
        const resolved = await resolveImport(this, analysis.meta.previewSource, id);
        if (!resolved) {
          throw new VueCsfError(
            id,
            `could not resolve the preview import "${analysis.meta.previewSource}"`
          );
        }
        return moveVueCsfMeta({
          code,
          filename: id,
          root: context.root,
          analysis,
          previewProxyId: previewProxyId(resolved, analysis.meta.previewImported),
        });
      },
    },
  };
}
