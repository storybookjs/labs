import { StorybookError } from 'storybook/internal/preview-errors';

import { type AddonErrorProps, storybookErrorProps } from '../shared/errors.ts';

/** Base of the errors the addon throws in the preview. */
export class AddonVueCsfRuntimeError extends StorybookError {
  constructor(props: AddonErrorProps) {
    super(storybookErrorProps(props));
  }
}

/** Thrown when a stories module has no meta: the addon's Vite plugin did not compile it. */
export class VueCsfMetaNotFoundError extends AddonVueCsfRuntimeError {
  constructor(filename: string | undefined) {
    super({
      name: 'VueCsfMetaNotFoundError',
      message: `the meta of ${filename ?? 'a stories file'} was not created: the addon's Vite plugin did not move its \`preview.meta()\` call to the module.`,
    });
  }
}

/** Thrown when the play function of a `<Story>` calls `mount`. */
export class VueCsfMountError extends AddonVueCsfRuntimeError {
  constructor() {
    super({
      name: 'VueCsfMountError',
      message:
        'the play function of a <Story> cannot call `mount`: the story is already mounted when it runs. Use `beforeEach` for what must run before the story is mounted.',
    });
  }
}

/** Thrown when a stories file fails while its stories are read. */
export class VueCsfExtractionError extends AddonVueCsfRuntimeError {
  constructor(filename: string | undefined, cause: unknown, explanation?: string) {
    super({
      name: 'VueCsfExtractionError',
      message:
        `${filename ?? 'a stories file'} failed while its stories were read. ` +
        (explanation ??
          `The <script setup> block and the props of each <Story> run once outside of any story to ` +
            `read the stories; they cannot depend on a story or its decorators.`) +
        ` Cause: ${cause instanceof Error ? cause.message : String(cause)}`,
      cause,
    });
  }
}
