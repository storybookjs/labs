import { fileURLToPath } from 'mlly';
import { readFileSync } from 'node:fs';
import { SourceMap, type SourceMapPayload } from 'node:module';
import { compileScript, parse } from 'vue/compiler-sfc';

import { analyzeVueCsf } from '../../compiler-shared/analyze/index.ts';
import { moveVueCsfMeta } from '../meta/compiler/move-meta.ts';
import type { TransformVueCsfResult } from '../shared/generated-code.ts';

/** Path of the fixture stories file. */
export const filename = '/project/src/Button.stories.vue';
export const root = '/project';
export const source: string = readFileSync(
  fileURLToPath(new URL('../../__fixtures__/Button.stories.vue', import.meta.url)),
  'utf8'
);
/** Preview proxy id, never resolved. */
const proxy = 'virtual:vue-csf/test/preview';

/** Returns a stories file that imports the preview and `Button`, then runs `script`. */
export const simple = (
  script: string,
  template = '<Story name="A" />',
  lang = ' lang="ts"'
): string =>
  `<script setup${lang}>\nimport preview from '#.storybook/preview';\nimport Button from './Button.vue';\n${script}\n</script>\n<template>${template}</template>`;

/** Returns the source line that the first output line with `text` maps to. */
export function sourceLineOf({ code, map }: TransformVueCsfResult, text: string): string {
  const line = code.split('\n').findIndex((content) => content.includes(text));
  const payload = JSON.parse(map.toString()) as SourceMapPayload;
  const entry = new SourceMap(payload).findEntry(line, 0);
  if (!('originalLine' in entry)) throw new Error(`"${text}" is not mapped`);
  return payload.sourcesContent[0]!.split('\n')[entry.originalLine]!;
}

/** Returns the stories file after the meta plugin. */
export function moved(sfc: string): TransformVueCsfResult {
  return moveVueCsfMeta({
    code: sfc,
    filename,
    root,
    analysis: analyzeVueCsf(sfc, filename),
    previewProxyId: proxy,
  });
}

/**
 * Returns the script `@vitejs/plugin-vue` compiles from the moved stories file in a build.
 */
export function compile(sfc: string): string {
  const { descriptor } = parse(moved(sfc).code, { filename });
  return compileScript(descriptor, { id: 'abc', inlineTemplate: true }).content;
}
