import addonDocs from '@storybook/addon-docs';
import { definePreview } from '@storybook/vue3-vite';

import '../src/style.css';

export default definePreview({
  addons: [addonDocs()],
  parameters: { layout: 'centered' },
});
