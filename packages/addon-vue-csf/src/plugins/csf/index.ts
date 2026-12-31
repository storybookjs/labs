import type { UnpluginOptions } from 'unplugin';

import { VueCsfPluginOrderError } from '../../compiler-shared/errors.ts';
import type { VueCsfPluginContext } from '../shared/context.ts';
import {
  CSF_PLUGIN_NAME,
  META_PLUGIN_NAME,
  MODULES_PLUGIN_NAME,
  VUE_PLUGIN_NAME,
} from '../shared/names.ts';
import { transformVueCsf } from './compiler/transform.ts';

/**
 * Throws when:
 *
 * - `@vitejs/plugin-vue` is missing;
 * - the CSF plugin is missing or before it;
 * - the meta plugin is missing or after it;
 * - the modules plugin is missing.
 */
export function checkPluginOrder(plugins: readonly { name: string }[]): void {
  const indexOf = (name: string) => plugins.findIndex((plugin) => plugin.name === name);
  const vue = indexOf(VUE_PLUGIN_NAME);
  const meta = indexOf(META_PLUGIN_NAME);
  if (vue === -1) {
    throw new VueCsfPluginOrderError(
      `\`@vitejs/plugin-vue\` was not found in the Vite config; it compiles \`.stories.vue\` files before ${CSF_PLUGIN_NAME}.`
    );
  }
  if (indexOf(CSF_PLUGIN_NAME) < vue) {
    throw new VueCsfPluginOrderError(
      `${CSF_PLUGIN_NAME} must come after \`@vitejs/plugin-vue\` in the Vite plugins.`
    );
  }
  if (meta === -1 || meta > vue) {
    throw new VueCsfPluginOrderError(
      `${META_PLUGIN_NAME} must come before \`@vitejs/plugin-vue\` in the Vite plugins: add every plugin \`vueCsfPlugin()\` returns.`
    );
  }
  if (indexOf(MODULES_PLUGIN_NAME) === -1) {
    throw new VueCsfPluginOrderError(
      `${MODULES_PLUGIN_NAME} was not found in the Vite plugins: add every plugin \`vueCsfPlugin()\` returns.`
    );
  }
}

/** Creates the plugin that turns each compiled stories module into a CSF factories module. */
export function csfPlugin(context: VueCsfPluginContext): UnpluginOptions {
  return {
    name: CSF_PLUGIN_NAME,
    vite: {
      configResolved({ plugins, root }) {
        checkPluginOrder(plugins);
        context.root = root;
      },
      moduleParsed({ meta: { vite } }) {
        if (vite?.cssScopeTo && context.isStoriesFile(vite.cssScopeTo[0])) {
          vite.cssScopeTo = [vite.cssScopeTo[0], undefined];
        }
      },
    },
    transform: {
      // Matches the main module of a `.vue` file only. `analyze(id)` without a source returns the analysis the meta plugin cached for the same file.
      filter: { id: /\.vue$/ },
      async handler(code, id) {
        if (!context.isStoriesFile(id)) return undefined;
        return transformVueCsf({
          code,
          filename: id,
          root: context.root,
          cwd: context.cwd,
          analysis: await context.analyze(id),
        });
      },
    },
  };
}
