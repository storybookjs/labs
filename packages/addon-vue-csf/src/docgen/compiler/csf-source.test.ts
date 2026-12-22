import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vite-plus/test';

// The CSF text itself is in the snapshots of `../__fixtures__`.
describe('sfcToCsfSource', () => {
  it('keeps the descriptions of the stories in production, where Vue drops comments', () => {
    const source = `<script setup lang="ts">
import preview from '#.storybook/preview';
const { Story } = preview.meta({});
</script>
<template>
  <!-- Described. -->
  <Story name="Prod" />
</template>
`;
    // Vue reads `NODE_ENV` when it loads, so it takes a process of its own.
    const program = `
      const { sfcToCsfSource } = await import(${JSON.stringify(new URL('./csf-source.ts', import.meta.url).href)});
      console.log(sfcToCsfSource(${JSON.stringify(source)}, '/project/src/A.stories.vue').code);
    `;
    const code = execFileSync(process.execPath, ['--input-type=module', '--eval', program], {
      env: { ...process.env, NODE_ENV: 'production', NODE_OPTIONS: '' },
      encoding: 'utf8',
    });
    expect(code).toMatchInlineSnapshot(`
      "
      export default {
      };

      /** Described. */
      export const Prod = {
        name: "Prod",
        args: {  },
      };

      "
    `);
  });
});
