import { digest } from 'ohash';
import { normalize } from 'pathe';
import type { MagicString } from 'vue/compiler-sfc';

/** Where the compiled stories module imports the runtime from. */
export const RUNTIME_ID = '@storybook/addon-vue-csf/internal/runtime';

/** Identifiers the plugins add to the stories file. */
export const ID = {
  preview: '__vueCsf_preview',
  storyComponents: '__vueCsf_storyComponents',
  meta: '__vueCsf_meta',
} as const;

/** The key the runtime keeps a stories file's meta under. */
export function metaKey(filename: string): string {
  return digest(normalize(filename)).slice(0, 16);
}

/** The result of a transform: the new code and its source map. */
export interface TransformVueCsfResult {
  code: string;
  map: ReturnType<MagicString['generateMap']>;
}
