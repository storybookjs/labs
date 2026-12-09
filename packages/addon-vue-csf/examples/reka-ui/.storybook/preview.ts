import addonDocs from '@storybook/addon-docs';
import vueCsf from '@storybook/addon-vue-csf';
import { setup } from '@storybook/vue3';
import { definePreview } from '@storybook/vue3-vite';

import '../src/style.css';

// An async app setup function: the stories read this value from `<script setup>` with `inject`,
// so the read mount has to wait for it too.
setup(async (app) => {
  const { themeKey } = await import('../src/theme.ts');
  app.provide(themeKey, { name: 'Reka', progressLabel: 'Loading' });
});

export default definePreview({
  addons: [addonDocs(), vueCsf()],
  parameters: { layout: 'centered' },
});
