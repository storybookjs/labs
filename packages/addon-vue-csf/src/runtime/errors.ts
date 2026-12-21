import { AddonVueCsfError } from '../shared/errors.ts';

/** Thrown when a stories file fails while its stories are read. */
export class VueCsfExtractionError extends AddonVueCsfError {
  constructor(filename: string | undefined, cause: unknown, explanation?: string) {
    super(
      `${filename ?? 'a stories file'} failed while its stories were read. ` +
        (explanation ??
          `The <script setup> block and the props of each <Story> run once outside of any story to ` +
            `read the stories; they cannot depend on a story or its decorators.`) +
        ` Cause: ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause }
    );
    this.name = 'VueCsfExtractionError';
  }
}
