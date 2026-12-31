import { definePreviewAddon, type PreviewAddon } from 'storybook/internal/csf';

export type { StoriesReadInfo } from './shared/stories-read-info.ts';
export type {
  Args,
  ComponentSlotsOf,
  StoryComponent,
  StoryContext,
  StoryProps,
  StorySlots,
  TemplateComponent,
  TemplateSlotProps,
  VueCsfMeta,
} from './types.ts';

/**
 * Preview addon of Vue Native CSF, for `definePreview({ addons })`. Types the `Story` and `Template` components returned by `preview.meta()`.
 */
export default function vueCsf(): PreviewAddon {
  return definePreviewAddon({});
}
