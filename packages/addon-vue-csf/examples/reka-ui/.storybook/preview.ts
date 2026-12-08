import addonDocs from '@storybook/addon-docs';
import vueCsf from '@storybook/addon-vue-csf';
import { definePreview } from '@storybook/vue3-vite';

import '../src/style.css';

export default definePreview({
  addons: [addonDocs(), vueCsf()],
  parameters: { layout: 'centered' },
});
