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

export interface VueCsfAnalysis {
  meta: VueCsfMeta;
  /** Where the meta statement is, in the source that was analyzed. */
  metaStatement: VueCsfMetaStatement;
  /** The value imports of both script blocks, in order. */
  imports: VueCsfImport[];
  /** The names both script blocks import or declare at their top level. */
  bindings: Set<string>;
  /** In template order. */
  stories: VueCsfStory[];
  /** Whether the file has a `<Template>`. */
  hasTemplate: boolean;
}

/**
 * Reads a `.stories.vue` file without running it: the static parts of the meta call and every
 * `<Story>`. Enforces the rules that make those parts static and throws a {@link VueCsfError} when
 * one is broken.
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
