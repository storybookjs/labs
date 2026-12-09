import { fileURLToPath } from 'mlly';

type Hook = (this: unknown, ...args: unknown[]) => unknown;

/** The function of a plugin hook, written as a function or as `{ handler }`. */
export const handler = (hook: unknown): Hook =>
  (typeof hook === 'function' ? hook : (hook as { handler: Hook }).handler) as Hook;

export const fixture: string = fileURLToPath(
  new URL('../../__fixtures__/Button.stories.vue', import.meta.url)
);

/** A bundler's plugin context, as far as the plugins use it. */
export const pluginContext: {
  resolve: (source: string) => Promise<{ id: string } | null>;
} = {
  resolve: async (source) =>
    source === '#.storybook/preview' ? { id: '/project/.storybook/preview.ts' } : null,
};

/** A stories file with one story. */
export const storiesFile = (name: string): string =>
  `<script setup>\nimport preview from '#.storybook/preview';\nconst { Story } = preview.meta({});\n</script>\n<template><Story name="${name}" /></template>\n`;

/** The main module `@vitejs/plugin-vue` makes of a stories file in a build. */
export const mainModule = (file: string): string =>
  `import _sfc_main from "${file}?vue&type=script&setup=true";\nexport default _sfc_main;\n`;

/** Module ids the plugins must leave alone. */
export const otherModules = (file: string): string[] => [
  `${file}?raw`,
  `${file}?url`,
  `${file}?vue&type=script&setup=true&lang.ts`,
  `${file}?vue&type=style&index=0&lang.css`,
  `${file}?vue&type=template`,
  file.replace('.stories.vue', '.vue'),
];
