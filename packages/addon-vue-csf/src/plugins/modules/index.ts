import type { UnpluginOptions } from 'unplugin';

import { packageFile } from '../../shared/package-files.ts';
import { RUNTIME_ID } from '../shared/generated-code.ts';
import { MODULES_PLUGIN_NAME } from '../shared/names.ts';
import {
  loadPreviewProxy,
  PREVIEW_PROXY_FILTER,
  RESOLVED_PREVIEW_PROXY_FILTER,
} from './compiler/preview-proxy.ts';

const escapeRegExp = (text: string) => text.replace(/[/\\^$*+?.()|[\]{}-]/g, '\\$&');
const RUNTIME_OR_PREVIEW_PROXY = new RegExp(
  `^${escapeRegExp(RUNTIME_ID)}$|${PREVIEW_PROXY_FILTER.source}`
);

/**
 * Creates the plugin that resolves the runtime, and resolves and serves the preview proxies. It runs first so Vite never pre-bundles the runtime late, which reloads the page and fails Vitest.
 */
export function modulesPlugin(): UnpluginOptions {
  return {
    name: MODULES_PLUGIN_NAME,
    enforce: 'pre',
    resolveId: {
      filter: { id: RUNTIME_OR_PREVIEW_PROXY },
      handler(id) {
        if (id === RUNTIME_ID) return packageFile('./internal/runtime');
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
