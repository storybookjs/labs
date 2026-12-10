import { createUnplugin, type UnpluginInstance } from 'unplugin';

import { csfPlugin } from './csf/index.ts';
import { metaPlugin } from './meta/index.ts';
import { modulesPlugin } from './modules/index.ts';
import { createPluginContext, type VueCsfPluginOptions } from './shared/context.ts';
import { templatesPlugin } from './templates/index.ts';

export type { VueCsfPluginOptions, VueCsfTemplateCompilationOptions } from './shared/context.ts';
export { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from './shared/names.ts';

/**
 * The plugins of Vue Native CSF, as an unplugin:
 *
 * - `storybook:vue-csf:meta` (`./meta`) moves the `preview.meta()` call of each `.stories.vue`
 *   file out of `<script setup>`, before the Vue plugin compiles the file;
 * - `storybook:vue-csf:modules` (`./modules`) resolves the runtime and serves the preview proxy
 *   modules;
 * - `storybook:vue-csf` (`./csf`) turns each compiled `.stories.vue` module into a CSF factories
 *   module, after the Vue plugin;
 * - `storybook:vue-csf:templates` (`./templates`) compiles the `template` strings of stories and
 *   decorators, only with `runtimeCompiler: false`.
 *
 * Only the Vite build is supported and tested (`./vite.ts`). The stories are compiled by
 * `@vitejs/plugin-vue`, and the plugins rely on its place in the plugin list.
 */
export const vueCsfUnplugin: UnpluginInstance<VueCsfPluginOptions | undefined, true> =
  createUnplugin((options) => {
    const context = createPluginContext(options);
    return [
      metaPlugin(context),
      modulesPlugin(),
      csfPlugin(context),
      ...(options?.runtimeCompiler === false && options.templateCompilation !== false
        ? [templatesPlugin(options.templateCompilation)]
        : []),
    ];
  });
