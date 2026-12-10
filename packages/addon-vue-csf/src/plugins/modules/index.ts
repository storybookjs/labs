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
 * Resolves the two kinds of module the compiled stories import: the addon's runtime, and the
 * preview proxy modules (`virtual:vue-csf/…/preview`), which it also serves.
 *
 * It runs before the bundler's own resolver (`enforce: 'pre'`): if Vite resolved the runtime as a
 * bare import, its dependency optimizer would only find it while the first stories load, then
 * pre-bundle it and reload the page (and fail a Vitest run). Svelte CSF does the same.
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
