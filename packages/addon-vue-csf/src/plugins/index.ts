import { createUnplugin, type UnpluginInstance } from 'unplugin';

import { csfPlugin } from './csf/index.ts';
import { metaPlugin } from './meta/index.ts';
import { modulesPlugin } from './modules/index.ts';
import { createPluginContext, type VueCsfPluginOptions } from './shared/context.ts';
import { templatesPlugin } from './templates/index.ts';

export type { VueCsfPluginOptions, VueCsfTemplateCompilationOptions } from './shared/context.ts';
export { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from './shared/names.ts';

/**
 * Plugins of Vue Native CSF, in run order (Vite only):
 *
 * 1. `storybook:vue-csf:meta`: moves `preview.meta()` out of `<script setup>`.
 * 2. `storybook:vue-csf:modules`: resolves the runtime and the preview proxies.
 * 3. `storybook:vue-csf`: turns each stories module compiled by Vue into CSF.
 * 4. `storybook:vue-csf:templates`: compiles `template` strings, if enabled.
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
