import { advancePositionWithClone } from '@vue/compiler-dom';
import type { UnpluginOptions } from 'unplugin';

import { VueCsfError, vuePosition } from '../../compiler-shared/errors.ts';
import { previewProxyId } from '../modules/compiler/preview-proxy.ts';
import type { VueCsfPluginContext } from '../shared/context.ts';
import { META_PLUGIN_NAME } from '../shared/names.ts';
import type { TransformVueCsfResult } from '../shared/generated-code.ts';
import { moveVueCsfMeta } from './compiler/move-meta.ts';

type Resolve = (source: string, importer?: string) => Promise<{ id: string } | null | undefined>;
// Rollup's and Vite's `this.error`, whose position gives the code frame.
type ReportError = (error: Error, position: { line: number; column: number }) => void;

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

/** Moves the meta call of a stories file, after resolving its preview import. */
async function moveMeta(
  context: VueCsfPluginContext,
  pluginContext: unknown,
  code: string,
  id: string
): Promise<TransformVueCsfResult> {
  const analysis = await context.analyze(id, code);
  const resolved = await resolveImport(pluginContext, analysis.meta.previewSource, id);
  if (!resolved) {
    const { previewLocal, previewSource } = analysis.meta;
    const previewImport = analysis.imports.find(({ specifiers }) =>
      specifiers.some(({ local }) => local === previewLocal)
    );
    throw new VueCsfError(id, `could not resolve the preview import "${previewSource}"`, {
      loc:
        previewImport &&
        vuePosition(
          advancePositionWithClone(
            { line: 1, column: 1, offset: 0 },
            code,
            previewImport.source.start
          )
        ),
    });
  }
  return moveVueCsfMeta({
    code,
    filename: id,
    root: context.root,
    analysis,
    previewProxyId: previewProxyId(resolved, analysis.meta.previewImported),
  });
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
        try {
          return await moveMeta(context, this, code, id);
        } catch (error) {
          const report = (this as unknown as { error?: ReportError } | undefined)?.error;
          if (error instanceof VueCsfError && error.loc && typeof report === 'function') {
            report.call(this, error, { line: error.loc.line, column: error.loc.column });
          }
          throw error;
        }
      },
    },
  };
}
