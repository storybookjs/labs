import type { Plugin } from 'vite';

import { vueCsfUnplugin, type VueCsfPluginOptions } from './index.ts';

export type { VueCsfPluginOptions, VueCsfTemplateCompilationOptions } from './index.ts';
export { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from './index.ts';

export function vueCsfPlugin(options: VueCsfPluginOptions = {}): Plugin[] {
  return vueCsfUnplugin.vite(options) as Plugin[];
}
