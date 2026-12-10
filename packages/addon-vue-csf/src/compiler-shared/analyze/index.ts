import { parse as parseSfc } from 'vue/compiler-sfc';

import { VueCsfError } from '../errors.ts';
import { readScript, type VueCsfMeta, type VueCsfMetaStatement } from './script.ts';

export interface VueCsfAnalysis {
  meta: VueCsfMeta;
  /** Where the meta statement is, in the source that was analyzed. */
  metaStatement: VueCsfMetaStatement;
}

/**
 * Reads a `.stories.vue` file without running it: the static parts of the meta call. Enforces the
 * rules that make those parts static and throws a {@link VueCsfError} when one is broken.
 */
export function analyzeVueCsf(source: string, filename: string): VueCsfAnalysis {
  const { descriptor, errors } = parseSfc(source, { filename, ignoreEmpty: false });
  if (errors.length > 0) {
    throw new VueCsfError(filename, `the file is not a valid Vue SFC: ${errors[0]!.message}`, {
      cause: errors[0],
    });
  }
  return readScript(descriptor, filename);
}
