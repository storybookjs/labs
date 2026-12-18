import { analyzeVueCsf } from '../index.ts';

/** Build a stories file from its `<script setup>` and template content. */
export const sfc = (script: string, template = '<Story name="A" />', lang = 'ts'): string =>
  `<script setup lang="${lang}">\n${script}\n</script>\n<template>\n${template}\n</template>\n`;

/** Minimal `<script setup>` content with an empty meta call. */
export const metaScript = `import preview from '#.storybook/preview';\nconst { Story } = preview.meta({});`;

export const analyze = (source: string): ReturnType<typeof analyzeVueCsf> =>
  analyzeVueCsf(source, 'a.stories.vue');

export const exportNames = (source: string): string[] =>
  analyze(source).stories.map((story) => story.exportName);
