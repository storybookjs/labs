import { definePreviewAddon, type PreviewAddon } from 'storybook/internal/csf';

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
 * The preview addon of Vue Native CSF. Registering it in `definePreview({ addons: [vueCsf()] })`
 * types `Story` and `Template` on the result of `preview.meta()`.
 */
export default function vueCsf(): PreviewAddon {
  return definePreviewAddon({});
}
