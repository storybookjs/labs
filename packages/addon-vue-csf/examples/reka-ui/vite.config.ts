import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import vue from '@vitejs/plugin-vue';
import { playwright } from '@vitest/browser-playwright';
import { resolve } from 'pathe';
import { defineConfig } from 'vitest/config';

const browser = () => ({
  enabled: true,
  headless: true,
  provider: playwright(),
  instances: [{ browser: 'chromium' as const }],
});

export default defineConfig({
  plugins: [vue()],
  // The tsconfig's `@/*` path alias, for the bundle (`PathAlias.stories.*`).
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  test: {
    projects: [
      {
        // Unit tests of the addon's runtime, which needs a DOM.
        extends: true,
        test: { name: 'runtime', include: ['src/**/*.test.ts'], browser: browser() },
      },
      {
        extends: true,
        // Adds the Storybook config's `viteFinal`, so `@storybook/addon-vue-csf`'s plugin runs here too.
        plugins: [storybookTest({ configDir: '.storybook' })],
        test: {
          name: 'storybook',
          browser: browser(),
        },
      },
    ],
  },
});
