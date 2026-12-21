import { fileURLToPath } from 'mlly';
import { readFileSync } from 'node:fs';
import { compileScript, parse } from 'vue/compiler-sfc';
import { expect } from 'vite-plus/test';

import { analyzeVueCsf } from '../../compiler-shared/analyze/index.ts';
import { moveVueCsfMeta } from '../meta/compiler/move-meta.ts';
import { metaKey, type TransformVueCsfResult } from '../shared/generated-code.ts';

/** Path of the fixture stories file. */
export const filename = '/project/src/Button.stories.vue';
export const root = '/project';
export const source: string = readFileSync(
  fileURLToPath(new URL('../../__fixtures__/Button.stories.vue', import.meta.url)),
  'utf8'
);
/** Preview proxy id, never resolved. */
export const proxy = 'virtual:vue-csf/test/preview';
export const runtime = '@storybook/addon-vue-csf/internal/runtime';
/** Meta key of {@link filename}, as JSON. */
export const key: string = JSON.stringify(metaKey(filename, root));

/** Returns a stories file that imports the preview and `Button`, then runs `script`. */
export const simple = (
  script: string,
  template = '<Story name="A" />',
  lang = ' lang="ts"'
): string =>
  `<script setup${lang}>\nimport preview from '#.storybook/preview';\nimport Button from './Button.vue';\n${script}\n</script>\n<template>${template}</template>`;

/** Asserts that the code contains both texts, with `first` before `second`. */
export function expectBefore(code: string, first: string, second: string): void {
  expect(code).toContain(first);
  expect(code).toContain(second);
  expect(code.indexOf(first)).toBeLessThan(code.indexOf(second));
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
 * Returns the script `@vitejs/plugin-vue` compiles from the moved stories file. `inlineTemplate` is on in builds and off in development.
 */
export function compile(sfc: string, inlineTemplate = true): string {
  const { descriptor } = parse(moved(sfc).code, { filename });
  return compileScript(descriptor, { id: 'abc', inlineTemplate }).content;
}
