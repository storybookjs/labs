import { analyzeVueCsf } from '../index.ts';

/** A stories file with a `<script setup>` and a template. */
export const sfc = (script: string, template = '<Story name="A" />', lang = 'ts'): string =>
  `<script setup lang="${lang}">\n${script}\n</script>\n<template>\n${template}\n</template>\n`;

/** A `<script setup>` content with a meta call and nothing else. */
export const metaScript = `import preview from '#.storybook/preview';\nconst { Story } = preview.meta({});`;

export const analyze = (source: string): ReturnType<typeof analyzeVueCsf> =>
  analyzeVueCsf(source, 'a.stories.vue');

export const exportNames = (source: string): string[] =>
  analyze(source).stories.map((story) => story.exportName);
