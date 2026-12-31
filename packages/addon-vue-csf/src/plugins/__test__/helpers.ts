import { fileURLToPath } from 'mlly';
import type { Plugin } from 'vite';
import { vi } from 'vite-plus/test';

import { vueCsfUnplugin } from '../index.ts';
import { CSF_PLUGIN_NAME, META_PLUGIN_NAME, MODULES_PLUGIN_NAME } from '../shared/names.ts';

type Hook = (this: unknown, ...args: unknown[]) => unknown;

/** Returns the function of a plugin hook, whether written as a function or as `{ handler }`. */
export const handler = (hook: unknown): Hook =>
  (typeof hook === 'function' ? hook : (hook as { handler: Hook }).handler) as Hook;

export const fixture: string = fileURLToPath(
  new URL('../../__fixtures__/Button.stories.vue', import.meta.url)
);

/** Fake plugin context whose `resolve` only knows `#.storybook/preview`. */
export const pluginContext: {
  resolve: (source: string) => Promise<{ id: string } | null>;
} = {
  resolve: async (source) =>
    source === '#.storybook/preview' ? { id: '/project/.storybook/preview.ts' } : null,
};

/** Returns the plugins of one `vueCsfPlugin()` call, as Vite sets them up for a project in `/project`. */
export function vitePlugins(): { meta: Plugin; modules: Plugin; csf: Plugin } {
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue('/project');
  let plugins: Plugin[];
  try {
    plugins = [vueCsfUnplugin.vite(undefined)].flat() as Plugin[];
  } finally {
    cwd.mockRestore();
  }
  const named = (name: string) => plugins.find((plugin) => plugin.name === name)!;
  const [meta, modules, csf] = [
    named(META_PLUGIN_NAME),
    named(MODULES_PLUGIN_NAME),
    named(CSF_PLUGIN_NAME),
  ];
  handler(csf.configResolved).call(
    {},
    { root: '/project', plugins: [meta, modules, { name: 'vite:vue' }, csf] }
  );
  return { meta, modules, csf };
}

/** Returns the source of a stories file with one story named `name`. */
export const storiesFile = (name: string): string =>
  `<script setup>\nimport preview from '#.storybook/preview';\nconst { Story } = preview.meta({});\n</script>\n<template><Story name="${name}" /></template>\n`;

/** Returns the main module `@vitejs/plugin-vue` generates for a stories file in a build. */
export const mainModule = (file: string): string =>
  `import _sfc_main from "${file}?vue&type=script&setup=true";\nexport default _sfc_main;\n`;

/** Returns module ids the plugins must ignore. */
export const otherModules = (file: string): string[] => [
  `${file}?raw`,
  `${file}?url`,
  `${file}?vue&type=script&setup=true&lang.ts`,
  `${file}?vue&type=style&index=0&lang.css`,
  `${file}?vue&type=template`,
  file.replace('.stories.vue', '.vue'),
];
