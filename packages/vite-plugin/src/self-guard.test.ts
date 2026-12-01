import { describe, expect, it } from 'vite-plus/test';

import { isRunningInVitePlugin, withPluginContext } from './self-guard.ts';

describe('isRunningInVitePlugin', () => {
  it.each([
    {
      name: 'outside the plugin context',
      run: async () => isRunningInVitePlugin(),
      expected: false,
    },
    {
      name: 'inside the plugin context',
      run: () => withPluginContext(async () => isRunningInVitePlugin()),
      expected: true,
    },
    {
      name: 'after an await inside the plugin context',
      run: () =>
        withPluginContext(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
          return isRunningInVitePlugin();
        }),
      expected: true,
    },
  ])('$name → $expected', async ({ run, expected }) => {
    expect(await run()).toBe(expected);
  });
});
