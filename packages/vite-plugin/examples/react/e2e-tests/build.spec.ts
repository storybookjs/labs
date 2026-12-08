import { expect, test } from '@playwright/test';

import { type DevServer, runVite, startDevServer, VITE_BIN } from './helpers/dev-server.ts';

let previewServer: DevServer | undefined;

test.beforeAll(async () => {
  // `buildWithApp` makes the app's own production build write Storybook into `dist/__storybook`.
  await runVite(['build']);
  previewServer = await startDevServer(
    [VITE_BIN, 'preview', '--host', '127.0.0.1', '--port', '5177', '--strictPort'],
    'http://127.0.0.1:5177/__storybook/index.json'
  );
});

test.afterAll(async () => {
  await previewServer?.stop();
});

test('the production build still serves the app at the root', async ({ page }) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Vite + React + Storybook plugin' })
  ).toBeVisible();
});

test('the production build serves Storybook at the development mount', async ({ page }) => {
  await page.goto('/__storybook?path=/story/example-button--primary');

  await expect(page).toHaveURL(
    'http://127.0.0.1:5177/__storybook/?path=/story/example-button--primary'
  );
  const preview = page.frameLocator('#storybook-preview-iframe');
  await expect(preview.getByRole('button', { name: 'Button' })).toBeVisible();
});

test('the production build serves the preview standalone and the story index', async ({
  page,
  request,
}) => {
  await page.goto('/__storybook/iframe.html?id=example-button--secondary&viewMode=story');
  await expect(page.getByRole('button', { name: 'Button' })).toBeVisible();

  const index = await (await request.get('/__storybook/index.json')).json();
  expect(index.entries['example-button--primary']).toMatchObject({ type: 'story' });
});
