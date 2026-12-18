import addonDocs from '@storybook/addon-docs';
import vueCsf from '@storybook/addon-vue-csf';
import { setup } from '@storybook/vue3';
import { definePreview } from '@storybook/vue3-vite';

import '../src/style.css';

// An async app setup function. The stories read the provided value with `inject` in `<script setup>`, so the mount that reads the stories has to wait for it too.
setup(async (app) => {
  const { themeKey } = await import('../src/theme.ts');
  app.provide(themeKey, { name: 'Reka', progressLabel: 'Loading' });
});

export default definePreview({
  addons: [addonDocs(), vueCsf()],
  parameters: { layout: 'centered' },
});
