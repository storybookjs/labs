import type { UnpluginOptions } from 'unplugin';

import { MODULES_PLUGIN_NAME } from '../shared/names.ts';
import {
  loadPreviewProxy,
  PREVIEW_PROXY_FILTER,
  RESOLVED_PREVIEW_PROXY_FILTER,
} from './compiler/preview-proxy.ts';

/** Resolves and serves the preview proxy modules (`virtual:vue-csf/…/preview`). */
export function modulesPlugin(): UnpluginOptions {
  return {
    name: MODULES_PLUGIN_NAME,
    enforce: 'pre',
    resolveId: {
      filter: { id: PREVIEW_PROXY_FILTER },
      handler(id) {
        return PREVIEW_PROXY_FILTER.test(id) ? `\0${id}` : undefined;
      },
    },
    load: {
      filter: { id: RESOLVED_PREVIEW_PROXY_FILTER },
      handler(id) {
        return RESOLVED_PREVIEW_PROXY_FILTER.test(id) ? loadPreviewProxy(id) : undefined;
      },
    },
  };
}
