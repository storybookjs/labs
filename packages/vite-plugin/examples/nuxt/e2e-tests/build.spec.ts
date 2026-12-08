import { expect, test } from '@playwright/test';

import { buildNuxt, startNuxtServer } from './helpers/production';

let stopServer: (() => void) | undefined;

test.beforeAll(async () => {
  // The module in `nuxt.config.ts` builds Storybook with the client and has Nitro publish it.
  await buildNuxt();
  stopServer = await startNuxtServer(5217, 'http://127.0.0.1:5217/__storybook/index.json');
});

test.afterAll(() => {
  stopServer?.();
});

test('nuxt build still renders and hydrates the Nuxt page', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Nuxt + Vite + Storybook' })).toBeVisible();
  await expect(page.getByText('Reactive', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add one', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Click count' })).toHaveText('1');
});

test('nuxt build serves Storybook at the development mount', async ({ page }) => {
  await page.goto('/__storybook/?path=/story/example-counter-button--primary');

  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(preview.getByRole('button', { name: 'Primary button', exact: true })).toBeVisible();
});

test('nuxt build serves the standalone preview and the story index', async ({ page, request }) => {
  await page.goto('/__storybook/iframe.html?id=example-counter-button--secondary&viewMode=story');
  await expect(page.getByRole('button', { name: 'Secondary button', exact: true })).toBeVisible();

  const index = await (await request.get('/__storybook/index.json')).json();
  expect(index.entries).toMatchObject({
    'example-counter-button--primary': { type: 'story' },
    'example-counter-button--secondary': { type: 'story' },
  });
});
