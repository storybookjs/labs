import { type CompilerError, ErrorCodes } from '@vue/compiler-dom';
import { parse as parseSfc } from 'vue/compiler-sfc';

import { VueCsfError, type VueCsfErrorPosition, vuePosition } from '../errors.ts';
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
  /** Top-level `const` declarations of the plain `<script>`, as written. */
  constants: string[];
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
  if (errors.length > 0) throw sfcError(filename, errors[0]!);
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
      'the `<template>` of a stories file must be plain HTML written in the file (no `lang` or `src`), so tools can read its stories',
      { loc: vuePosition(template.loc.start) }
    );
  }

  const { meta, metaStatement, bindings, imports, constants } = readScript(descriptor, filename);
  const { stories, hasTemplate } = readTemplate(template.ast, meta, bindings, filename);
  checkStories(stories, bindings, filename);
  return { meta, metaStatement, imports, bindings, constants, stories, hasTemplate };
}

function sfcError(filename: string, error: CompilerError | SyntaxError): VueCsfError {
  const start = 'loc' in error ? error.loc?.start : undefined;
  let message = error.message;
  let loc: VueCsfErrorPosition | undefined = start && vuePosition(start);
  // An invalid expression ends with Babel's position in it. Vue parses the expression with one
  // character before it, so Babel's column is one past the file's.
  const inExpression =
    start && 'code' in error && error.code === ErrorCodes.X_INVALID_EXPRESSION
      ? / \((\d+):(\d+)\)$/.exec(message)
      : null;
  if (start && inExpression) {
    const line = Number(inExpression[1]);
    const column = Number(inExpression[2]);
    loc =
      line === 1
        ? { line: start.line, column: start.column - 2 + column }
        : { line: start.line + line - 1, column };
    message = message.slice(0, inExpression.index);
  }
  return new VueCsfError(filename, `the file is not a valid Vue SFC: ${message}`, {
    cause: error,
    loc,
  });
}
