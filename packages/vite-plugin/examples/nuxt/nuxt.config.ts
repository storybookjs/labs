import path from 'node:path';

import { experimental_vitePlugin } from '@storybook/vite-plugin';

const STORYBOOK_BASE = '/__storybook';

export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',
  devtools: { enabled: false },
  telemetry: false,
  // Stories belong to Storybook; keep them out of Nuxt's component and page scanning.
  ignore: ['**/*.stories.ts'],
  modules: [
    (_options, nuxt): void => {
      // The static Storybook that `nuxt build` produces alongside the app.
      const storybookOutputDir = path.join(nuxt.options.buildDir, 'storybook-static');
      if (!nuxt.options.dev) {
        // Nitro assembles the deployed output, so it publishes Storybook under the same mount.
        nuxt.options.nitro.publicAssets ??= [];
        nuxt.options.nitro.publicAssets.push({
          dir: storybookOutputDir,
          baseURL: STORYBOOK_BASE,
          maxAge: 0,
        });
      }

      nuxt.hook('vite:extendConfig', (config: { plugins?: unknown[] }, { isClient }) => {
        if (isClient) {
          config.plugins?.push(
            experimental_vitePlugin({
              configDir: path.join(nuxt.options.rootDir, '.storybook'),
              base: STORYBOOK_BASE,
              buildWithApp: { outputDir: storybookOutputDir },
            })
          );
        }
      });
    },
  ],
});
