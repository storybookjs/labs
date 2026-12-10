import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'mlly';
import { join } from 'pathe';
import { loadCsf, vitestTransform } from 'storybook/internal/csf-tools';
import { createServer, type Plugin } from 'vite';
import { describe, expect, it } from 'vite-plus/test';

import { RUNTIME_ID } from './shared/generated-code.ts';
import { vueCsfPlugin } from './vite.ts';

/** The runtime comes later in the stack: a module with the names the generated code imports. */
const runtimeStub: Plugin = {
  name: 'runtime-stub',
  enforce: 'pre',
  resolveId: (id) => (id === RUNTIME_ID ? '\0runtime' : undefined),
  load: (id) =>
    id === '\0runtime'
      ? 'export const createRuntimeStory = () => ({});\nexport const storyComponents = () => ({});\nexport const metaOf = () => ({});'
      : undefined,
};

const root = fileURLToPath(new URL('./__test__/project', import.meta.url));

/** What the Vite dev server serves for a stories file, compiled by the real Vue plugin. */
async function serve(file: string): Promise<string> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [vue(), vueCsfPlugin(), runtimeStub],
  });
  try {
    return (await server.transformRequest(file))!.code;
  } finally {
    await server.close();
  }
}

describe('with the Vue plugin, in development', () => {
  it.each([
    ['a JavaScript', 'JavaScript.stories.vue'],
    ['a TypeScript', 'TypeScript.stories.vue'],
  ])('compiles %s stories file into a module core reads', async (_, name) => {
    const file = join(root, name);
    const code = await serve(file);
    expect(code).not.toContain('export default');
    expect(code).not.toContain('_rerender_only');
    expect(code).not.toContain('__VUE_HMR_RUNTIME__.reload');

    const csf = loadCsf(code, { fileName: file, makeTitle: (title) => title ?? '' }).parse();
    expect(csf.meta).toMatchObject({ title: 'Atoms/Button', tags: ['autodocs'] });
    expect(Object.keys(csf._stories)).toEqual(['Disabled', 'Primary', 'Größe']);

    await expect(
      vitestTransform({
        code,
        fileName: file,
        configDir: join(root, '.storybook'),
        stories: [{ directory: root, files: '**/*.stories.vue', titlePrefix: '' }],
        tagsFilter: { include: ['test'], exclude: [], skip: [] },
        previewLevelTags: [],
      })
    ).resolves.toBeDefined();
  });
});
