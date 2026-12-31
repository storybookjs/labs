import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'mlly';
import { join, relative } from 'pathe';
import { loadCsf, vitestTransform } from 'storybook/internal/csf-tools';
import { build, createServer, type Plugin, type Rolldown } from 'vite';
import { describe, expect, it } from 'vite-plus/test';

import { RUNTIME_ID } from './shared/generated-code.ts';
import { vueCsfPlugin } from './vite.ts';

/** A plugin of the project that would resolve the runtime first if the addon's was not `pre` too. */
const otherResolver: Plugin = {
  name: 'other-resolver',
  enforce: 'pre',
  resolveId: (id) => (id === RUNTIME_ID ? '\0other' : undefined),
};

const root = fileURLToPath(new URL('./__test__/project', import.meta.url));
const addonDir = fileURLToPath(new URL('../..', import.meta.url));

/** Replaces the parts of a served module that depend on the machine. */
const withoutPaths = (code: string) =>
  code
    .replaceAll(/virtual:vue-csf\/[\w-]+\//g, 'virtual:vue-csf/<preview>/')
    .replaceAll(/\/@fs\/[^"]*\/node_modules\//g, '<node_modules>/')
    .replaceAll(root, '<project>')
    // Relative to the working directory, the package or the repository, and not to Vite's root.
    .replaceAll(`"importPath":"./${relative(process.cwd(), root)}/`, '"importPath":"<project>/')
    // Vite serves the runtime with `/@fs` only when the addon is built.
    .replaceAll(`/@fs/${addonDir.replace(/^\//, '')}`, '<addon>/')
    .replaceAll(addonDir, '<addon>/');

/** What the Vite dev server serves for a stories file, compiled by the real Vue plugin. */
async function serve(file: string): Promise<string> {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [vue(), vueCsfPlugin(), otherResolver],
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
    await expect(withoutPaths(code)).toMatchFileSnapshot(`${file}.served.snapshot`);

    const csf = loadCsf(code, { fileName: file, makeTitle: (title) => title ?? '' }).parse();
    expect(csf.meta).toMatchObject({ title: 'Atoms/Button', tags: ['autodocs'] });
    expect(Object.keys(csf._stories)).toEqual(['Disabled', 'Primary', 'Größe']);

    const tested = await vitestTransform({
      code,
      fileName: file,
      configDir: join(root, '.storybook'),
      stories: [{ directory: root, files: '**/*.stories.vue', titlePrefix: '' }],
      tagsFilter: { include: ['test'], exclude: [], skip: [] },
      previewLevelTags: [],
    });
    const testsStart = tested.code.indexOf('const _isRunningFromThisFile');
    expect(tested.code.slice(testsStart)).toMatchInlineSnapshot(`
      "const _isRunningFromThisFile = convertToFilePath(import.meta.url).includes(globalThis.__vitest_worker__.filepath ?? _expect.getState().testPath);
      if (_isRunningFromThisFile) {
        _test("Disabled", _testStory({ exportName: "Disabled", story: __vueCsf_story0, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--disabled", componentPath: "/Button.vue", componentName: "Button" }));
        _test("Primary", _testStory({ exportName: "Primary", story: __vueCsf_story1, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--primary", componentPath: "/Button.vue", componentName: "Button" }));
        _test("Größe", _testStory({ exportName: "Größe", story: __vueCsf_story2, meta: __vueCsf_meta, skipTags: [], storyId: "atoms-button--größe", componentPath: "/Button.vue", componentName: "Button" }));
      }
      "
    `);
  });
});

/** The CSS a production build of a stories file emits. */
async function buildCss(file: string): Promise<string> {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [vue(), vueCsfPlugin()],
    build: {
      write: false,
      target: 'esnext',
      lib: { entry: file, formats: ['es'], cssFileName: 'style' },
      rolldownOptions: { external: [/^vue$/, /^storybook\//, /^@storybook\//] },
    },
  });
  return [result]
    .flat()
    .flatMap((bundle) => ('output' in bundle ? bundle.output : []))
    .filter(
      (chunk): chunk is Rolldown.OutputAsset =>
        chunk.type === 'asset' && chunk.fileName.endsWith('.css')
    )
    .map((asset) => String(asset.source))
    .join('');
}

describe('with the Vue plugin, in a production build', () => {
  it('keeps the scoped styles of a stories file', async () => {
    expect(await buildCss(join(root, 'Styles.stories.vue'))).toMatch(
      /^p\[data-v-([\da-f]+)\]\{color:red\}span\[data-v-\1\]\{color:#00f\}/
    );
  });
});
