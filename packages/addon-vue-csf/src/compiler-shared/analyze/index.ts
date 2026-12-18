import { parse as parseSfc } from 'vue/compiler-sfc';

import { VueCsfError } from '../errors.ts';
import {
  readScript,
  type VueCsfImport,
  type VueCsfMeta,
  type VueCsfMetaStatement,
} from './script.ts';
import { checkStories, type VueCsfStory } from './stories.ts';
import { readTemplate } from './template.ts';

/** The result of {@link analyzeVueCsf}. */
export interface VueCsfAnalysis {
  /** Static data of the `preview.meta()` call. */
  meta: VueCsfMeta;
  /** Location of the meta statement. */
  metaStatement: VueCsfMetaStatement;
  /** Value imports of both script blocks, plain `<script>` first. */
  imports: VueCsfImport[];
  /** Top-level names of both script blocks. */
  bindings: Set<string>;
  /** `<Story>` components, in template order. */
  stories: VueCsfStory[];
  /** Whether the template has a `<Template>`. */
  hasTemplate: boolean;
}

/**
 * Statically read the meta call and the stories of a `.stories.vue` file.
 *
 * @throws {VueCsfError} When the file breaks a rule of the format.
 */
export function analyzeVueCsf(source: string, filename: string): VueCsfAnalysis {
  const { descriptor, errors } = parseSfc(source, { filename, ignoreEmpty: false });
  if (errors.length > 0) {
    throw new VueCsfError(filename, `the file is not a valid Vue SFC: ${errors[0]!.message}`, {
      cause: errors[0],
    });
  }
  const { template } = descriptor;
  if (!template) {
    throw new VueCsfError(
      filename,
      'a stories file needs a `<template>` with its `<Story>` components'
    );
  }
  if ((template.lang && template.lang !== 'html') || template.src || !template.ast) {
    throw new VueCsfError(
      filename,
      'the `<template>` of a stories file must be plain HTML written in the file (no `lang` or `src`), so tools can read its stories'
    );
  }

  const { meta, metaStatement, bindings, imports } = readScript(descriptor, filename);
  const { stories, hasTemplate } = readTemplate(template.ast, meta, bindings, filename);
  checkStories(stories, bindings, filename);
  return { meta, metaStatement, imports, bindings, stories, hasTemplate };
}
