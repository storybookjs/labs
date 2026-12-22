import { digest } from 'ohash';
import { relative } from 'pathe';
import type { MagicString } from 'vue/compiler-sfc';

/** Module id of the addon's runtime. */
export const RUNTIME_ID = '@storybook/addon-vue-csf/internal/runtime';

/** Identifiers of the generated code. They start with `RESERVED_PREFIX`, which a stories file cannot declare. */
export const ID = {
  preview: '__vueCsf_preview',
  storyComponents: '__vueCsf_storyComponents',
  readStories: '__vueCsf_readStories',
  stories: '__vueCsf_stories',
  metaOf: '__vueCsf_metaOf',
  component: '__vueCsf_component',
  info: '__vueCsf_info',
  meta: '__vueCsf_meta',
  /** Import of `vue` in the compiled templates, suffixed when the module already uses the name. */
  vue: '__vueCsf_vue',
  /** Prefix of the local each story is declared as, followed by its index. */
  story: '__vueCsf_story',
} as const;

/** Returns the runtime key of a stories file's meta: a short hash of its path from `root`. */
export function metaKey(filename: string, root: string): string {
  return digest(relative(root, filename)).slice(0, 16);
}

/** Result of a transform. */
export interface TransformVueCsfResult {
  /** Transformed code. */
  code: string;
  /** Source map from the original code to `code`. */
  map: ReturnType<MagicString['generateMap']>;
}
