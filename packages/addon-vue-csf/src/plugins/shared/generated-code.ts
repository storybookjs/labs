import { digest } from 'ohash';
import { normalize } from 'pathe';
import type { MagicString } from 'vue/compiler-sfc';

/**
 * What the code the plugins generate has in common: the meta plugin writes these names into the
 * stories file, and the CSF plugin reads them in the module the Vue plugin compiles from it.
 */

/** Where the compiled stories module imports the runtime from. */
export const RUNTIME_ID = '@storybook/addon-vue-csf/internal/runtime';

/** Identifiers the plugins add to the stories file and its compiled module. */
export const ID = {
  preview: '__vueCsf_preview',
  storyComponents: '__vueCsf_storyComponents',
  readStories: '__vueCsf_readStories',
  stories: '__vueCsf_stories',
  metaOf: '__vueCsf_metaOf',
  component: '__vueCsf_component',
  info: '__vueCsf_info',
  meta: '__vueCsf_meta',
} as const;

/** The key the runtime keeps a stories file's meta under (`storyComponents`, `metaOf`). */
export function metaKey(filename: string): string {
  return digest(normalize(filename)).slice(0, 16);
}

/** The result of a transform: the new code and its source map. */
export interface TransformVueCsfResult {
  code: string;
  map: ReturnType<MagicString['generateMap']>;
}
