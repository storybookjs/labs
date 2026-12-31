import type { Parameters } from 'storybook/internal/csf';

/**
 * What the `setup()` functions of the preview get as their third argument while the stories of a file are read. There is no story then: their second argument, the story context, is `undefined`. When a story renders, it is the other way around.
 *
 * @example
 * ```ts
 * import type { StoriesReadInfo } from '@storybook/addon-vue-csf';
 * import { setup } from '@storybook/vue3';
 *
 * setup((app, storyContext, readInfo?: StoriesReadInfo) => {
 *   const parameters = storyContext?.parameters ?? readInfo?.parameters;
 * });
 * ```
 */
export interface StoriesReadInfo {
  /**
   * Import path of the stories file. A symbolic link is resolved, so the path of a linked file is not the one in Storybook's index.
   *
   * @example './src/Button.stories.vue'
   */
  fileName?: string;
  /**
   * Parameters of the whole file: those of the preview, merged with those of `preview.meta()`. They have the import path as `fileName`, as the parameters of a story do. Those set on a `<Story>` are not known yet.
   */
  parameters: Parameters;
}
