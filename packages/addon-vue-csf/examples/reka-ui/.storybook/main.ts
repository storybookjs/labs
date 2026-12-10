import { defineMain } from '@storybook/vue3-vite/node';

export default defineMain({
  framework: '@storybook/vue3-vite',
  // `.stories.ts` for `SlotArgs.stories.ts`, the reference for slot args.
  stories: ['../src/**/*.stories.vue', '../src/**/*.stories.ts'],
  addons: ['@storybook/addon-docs', '@storybook/addon-vitest', '@storybook/addon-vue-csf'],
  core: { disableTelemetry: true },
});
