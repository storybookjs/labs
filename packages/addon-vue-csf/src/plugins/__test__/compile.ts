import { fileURLToPath } from 'mlly';
import { readFileSync } from 'node:fs';
import { compileScript, parse } from 'vue/compiler-sfc';
import { expect } from 'vite-plus/test';

import { analyzeVueCsf } from '../../compiler-shared/analyze/index.ts';
import { moveVueCsfMeta } from '../meta/compiler/move-meta.ts';
import { metaKey, type TransformVueCsfResult } from '../shared/generated-code.ts';

/** The stories file the compiler tests use, as if it were at {@link filename}. */
export const filename = '/project/src/Button.stories.vue';
export const source: string = readFileSync(
  fileURLToPath(new URL('../../__fixtures__/Button.stories.vue', import.meta.url)),
  'utf8'
);
/** A preview proxy id; the transforms only write it as an import source. */
export const proxy = 'virtual:vue-csf/test/preview';
export const runtime = '@storybook/addon-vue-csf/internal/runtime';
/** The meta key of {@link filename}, as written in generated code. */
export const key: string = JSON.stringify(metaKey(filename));

/** A stories file with a `<script setup>` that imports the preview and `Button`. */
export const simple = (
  script: string,
  template = '<Story name="A" />',
  lang = ' lang="ts"'
): string =>
  `<script setup${lang}>\nimport preview from '#.storybook/preview';\nimport Button from './Button.vue';\n${script}\n</script>\n<template>${template}</template>`;

/** Asserts that both texts are in the code, the first one before the second. */
export function expectBefore(code: string, first: string, second: string): void {
  expect(code).toContain(first);
  expect(code).toContain(second);
  expect(code.indexOf(first)).toBeLessThan(code.indexOf(second));
}

/** The stories file after the meta plugin: the meta statement moved to the plain `<script>`. */
export function moved(sfc: string): TransformVueCsfResult {
  return moveVueCsfMeta({
    code: sfc,
    filename,
    analysis: analyzeVueCsf(sfc, filename),
    previewProxyId: proxy,
  });
}

/**
 * What `@vitejs/plugin-vue` emits from the moved file: for a production build the template is
 * inlined into `setup()` (`inlineTemplate`); in development it is a separate render function.
 */
export function compile(sfc: string, inlineTemplate = true): string {
  const { descriptor } = parse(moved(sfc).code, { filename });
  return compileScript(descriptor, { id: 'abc', inlineTemplate }).content;
}
