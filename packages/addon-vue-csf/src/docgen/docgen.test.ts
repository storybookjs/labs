import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { dirname, join } from 'pathe';
import { formatTemplate, type SnippetTemplate } from 'storybook/internal/docs-tools';
import { logger } from 'storybook/internal/node-logger';
import type { DocgenPayload, IndexEntry, StoryDocsPayload } from 'storybook/internal/types';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { writeCsfCacheFile } from './cache/index.ts';
import { VueCsfError } from '../compiler-shared/errors.ts';
import { cacheFileFor } from './cache/paths.ts';
import { createRestore, csfCacheError, displayPaths } from './cache/restore.ts';
import { createVueCsfStoryDocsProvider, DOCGEN_WORKER, finishStoryDocs } from './story-docs.ts';
import { createDocgenProvider } from './worker.ts';

vi.mock('storybook/internal/common', async (importOriginal) => ({
  ...(await importOriginal<typeof import('storybook/internal/common')>()),
  resolvePathInStorybookCache: (name: string) =>
    join(process.cwd(), 'node_modules/.cache/test', name),
}));

const sfc = (script: string, template: string) =>
  `<script setup lang="ts">\nimport preview from '#.storybook/preview';\n${script}\n</script>\n<template>\n${template}\n</template>\n`;

const temporary: string[] = [];
const temporaryFolder = (prefix: string) => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  temporary.push(folder);
  return folder;
};
afterEach(() => {
  temporary.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true }));
});

/**
 * A project with one stories file and the given files; the working directory is its root while the test runs.
 */
function project(files: Record<string, string> = {}) {
  const root = temporaryFolder('vue-csf-docgen-');
  mkdirSync(join(root, 'src'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  writeFileSync(
    join(root, 'src/Card.stories.vue'),
    `<script setup lang="ts">\nimport preview from '#.storybook/preview';\nimport Card from './Card.vue';\n/** A card. */\nconst { Story } = preview.meta({ component: Card });\n</script>\n<template>\n<!-- First. -->\n<Story name="A" :args="{ heading: 'x' }" />\n<Story name="Static" as-child><Card heading="y" /></Story>\n</template>\n`
  );
  const cwd = process.cwd();
  process.chdir(root);
  return { root, restore: () => process.chdir(cwd) };
}

const GENERATED_NOTE =
  '\n\nReported on the CSF code the Vue CSF addon generates from ./src/Card.stories.vue for the Vue renderer, not on the stories file itself.';

const entry = (importPath: string): IndexEntry =>
  ({
    type: 'story',
    subtype: 'story',
    id: 'card--a',
    name: 'A',
    title: 'Card',
    importPath,
    exportName: 'A',
    tags: [],
  }) as IndexEntry;

describe('the docgen worker', () => {
  it('hands the renderer the CSF file of a .stories.vue entry and puts the stories file back', async () => {
    const { root, restore } = project();
    try {
      const next = vi.fn<(input: { entry: IndexEntry }) => Promise<DocgenPayload>>(
        async ({ entry: given }) => {
          const importPath = (given as { importPath: string }).importPath;
          return {
            id: 'card',
            name: 'Card',
            path: importPath,
            jsDocTags: {},
            error: { name: 'x', message: `${importPath}: failed in ${join(root, importPath)}` },
          } as DocgenPayload;
        }
      );
      const payload = await createDocgenProvider()(next)({
        entry: entry('./src/Card.stories.vue'),
      });
      const handed = (next.mock.calls[0]![0].entry as { importPath: string }).importPath;
      expect(handed).toMatch(
        /^\.\/node_modules\/\.cache\/test\/addon-vue-csf\/[\w-]+\/src\/Card\.stories\.vue\.stories\.ts$/
      );
      expect(readFileSync(join(root, handed), 'utf8')).toContain(
        `import Card from '${root}/src/Card.vue';\n\n/** A card. */\nexport default {\n  component: Card,\n};`
      );
      expect(payload?.path).toBe('./src/Card.stories.vue');
      expect(payload?.error?.message).toBe(
        `./src/Card.stories.vue: failed in ./src/Card.stories.vue${GENERATED_NOTE}`
      );
    } finally {
      restore();
    }
  });

  it('drops the code frame, the position and the CSF text from an error, and says where it comes from', async () => {
    const { root, restore } = project();
    try {
      const next = vi.fn<(input: { entry: IndexEntry }) => Promise<DocgenPayload>>(
        async ({ entry: given }) => {
          const importPath = (given as { importPath: string }).importPath;
          const code = readFileSync(join(root, importPath), 'utf8');
          return {
            id: 'card',
            name: 'Card',
            path: importPath,
            jsDocTags: {},
            error: {
              name: 'No component',
              message: `No component import found\n${join(root, importPath)}: (3:0)\n> 3 | export default { component: Card };\n    | ^\n\n${importPath}:\n${code}`,
            },
          } as DocgenPayload;
        }
      );
      const payload = await createDocgenProvider()(next)({
        entry: entry('./src/Card.stories.vue'),
      });
      expect(payload?.error?.message).toBe(`No component import found${GENERATED_NOTE}`);
    } finally {
      restore();
    }
  });

  it('leaves the plain script copied into the CSF file out of an error', async () => {
    const { root, restore } = project({
      'src/Plain.stories.vue': `<script lang="ts">\nconst HEADING = 'From the plain script';\n</script>\n${sfc(`import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card });`, '<Story name="A" :args="{ heading: HEADING }" />')}`,
    });
    try {
      const next = async ({ entry: given }: { entry: IndexEntry }) => {
        const importPath = (given as { importPath: string }).importPath;
        const code = readFileSync(join(root, importPath), 'utf8');
        return {
          id: 'plain',
          name: 'Card',
          path: importPath,
          jsDocTags: {},
          error: {
            name: 'x',
            message: `Unexpected value\n${join(root, importPath)}: (3:0)\n> 3 | const HEADING = 'From the plain script';\n    | ^\n\n${importPath}:\n${code}`,
          },
        } as DocgenPayload;
      };
      const payload = await createDocgenProvider()(next)({
        entry: entry('./src/Plain.stories.vue'),
      });
      expect(payload?.error?.message).toBe(
        `Unexpected value${GENERATED_NOTE.replace('Card.stories.vue', 'Plain.stories.vue')}`
      );
    } finally {
      restore();
    }
  });

  it('keeps the lines of a message that are not a code frame, without positions in the CSF file', async () => {
    const { restore } = project();
    try {
      const next = async ({ entry: given }: { entry: IndexEntry }) =>
        ({
          id: 'card',
          name: 'Card',
          path: (given as { importPath: string }).importPath,
          jsDocTags: {},
          error: {
            name: 'x',
            message: `Unexpected token: (3:0)\nExpected one of\n  | "primary"\n  | "ghost"\nCSF: unexpected title (line 3, col 41)\nUse a ratio (16:9) here, at ${(given as { importPath: string }).importPath}:3:41\n    |      ^ Unexpected token`,
          },
        }) as DocgenPayload;
      const payload = await createDocgenProvider()(next)({
        entry: entry('./src/Card.stories.vue'),
      });
      expect(payload?.error?.message).toBe(
        `Unexpected token\nExpected one of\n  | "primary"\n  | "ghost"\nCSF: unexpected title\nUse a ratio (16:9) here, at ./src/Card.stories.vue${GENERATED_NOTE}`
      );
    } finally {
      restore();
    }
  });

  it('passes any other entry on unchanged', async () => {
    const next = vi.fn<() => Promise<undefined>>(async () => undefined);
    const input = { entry: entry('./src/Card.stories.ts') };
    await createDocgenProvider()(next)(input);
    expect(next).toHaveBeenCalledWith(input);
  });
});

describe('writeCsfCacheFile', () => {
  it('resolves TS path aliases from the stories file, and restores them', async () => {
    const { root, restore } = project({
      'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
      'src/components/Card.vue': '<template><section /></template>\n',
      'node_modules/pkg/package.json': JSON.stringify({ name: 'pkg', main: 'index.js' }),
      'node_modules/pkg/index.js': 'export const x = 1;\n',
      'src/Alias.stories.vue': sfc(
        `import Card from '@/components/Card.vue';\nimport Other from '~vite/Other.vue';\nimport { x } from 'pkg';\nconst { Story } = preview.meta({ component: Card });`,
        '<Story name="A" />'
      ),
    });
    try {
      const cache = await writeCsfCacheFile('./src/Alias.stories.vue');
      const code = readFileSync(cache.cacheFile, 'utf8');
      expect(code).toContain(`import Card from '${root}/src/components/Card.vue';`);
      // An alias only Vite knows is not resolved; a package resolves from the cache folder.
      expect(code).toContain("import Other from '~vite/Other.vue';");
      expect(code).toContain("import { x } from 'pkg';");
      expect(cache.restore(`import Card from '${root}/src/components/Card.vue';`)).toBe(
        "import Card from '@/components/Card.vue';"
      );
    } finally {
      restore();
    }
  });

  it('imports a package by its path when it does not resolve from the CSF file', async () => {
    const { root, restore } = project({
      'packages/ui/node_modules/local-kit/package.json': JSON.stringify({
        name: 'local-kit',
        main: 'index.js',
      }),
      'packages/ui/node_modules/local-kit/index.js': 'export const Kit = {};\n',
      'packages/ui/src/Kit.stories.vue': sfc(
        `import { Kit } from 'local-kit';\nconst { Story } = preview.meta({ component: Kit });`,
        '<Story name="A" />'
      ),
    });
    try {
      const cache = await writeCsfCacheFile('./packages/ui/src/Kit.stories.vue');
      const absolute = `import { Kit } from '${root}/packages/ui/node_modules/local-kit/index.js';`;
      expect(readFileSync(cache.cacheFile, 'utf8')).toContain(absolute);
      expect(cache.restore(absolute)).toBe("import { Kit } from 'local-kit';");
    } finally {
      restore();
    }
  });

  it('gives two projects that share a cache folder their own CSF files', () => {
    expect(cacheFileFor('/a/src/Card.stories.vue', '/a')).not.toBe(
      cacheFileFor('/b/src/Card.stories.vue', '/b')
    );
  });

  it('gives each stories file its own CSF file, also outside the project', async () => {
    const outer = temporaryFolder('vue-csf-outer-');
    const story = sfc(`const { Story } = preview.meta({});`, '<Story name="A" />');
    for (const path of ['a/X.stories.vue', 'proj/__/a/X.stories.vue']) {
      mkdirSync(dirname(join(outer, path)), { recursive: true });
      writeFileSync(join(outer, path), story);
    }
    const cwd = process.cwd();
    process.chdir(join(outer, 'proj'));
    try {
      const outside = await writeCsfCacheFile(join(outer, 'a/X.stories.vue'));
      const inside = await writeCsfCacheFile('./__/a/X.stories.vue');
      expect(outside.cacheFile).not.toBe(inside.cacheFile);
      const cacheRoot = join(outer, 'proj/node_modules/.cache/test/addon-vue-csf/');
      expect(outside.cacheFile.startsWith(cacheRoot)).toBe(true);
      expect(inside.cacheFile.startsWith(cacheRoot)).toBe(true);
      expect(outside.importPath).toBe('../a/X.stories.vue');
    } finally {
      process.chdir(cwd);
    }
  });
});

describe('displayPaths', () => {
  it('shows the absolute paths of a message from the project or the package', () => {
    const cwd = realpathSync(tmpdir());
    expect(
      displayPaths(
        `No metadata for "Root" of ${cwd}/x/node_modules/.pnpm/ui@1/node_modules/ui/dist/index.js. See ${cwd}/src/Card.vue, not /docs/page or https://example.com/a/b.`,
        cwd
      )
    ).toBe(
      'No metadata for "Root" of ui/dist/index.js. See ./src/Card.vue, not /docs/page or https://example.com/a/b.'
    );
  });

  it('shows a file outside of the project relative to it', () => {
    const folder = temporaryFolder('vue-csf-paths-');
    mkdirSync(join(folder, 'app'));
    mkdirSync(join(folder, 'lib'));
    writeFileSync(join(folder, 'lib/Card.vue'), '');
    expect(
      displayPaths(`See ${folder}/lib/Card.vue or ratio=${folder}/lib.`, join(folder, 'app'))
    ).toBe('See ../lib/Card.vue or ratio=../lib.');
  });

  it('keeps what is not a file outside of the project as written', () => {
    const text = [
      'See /docs/page, /^foo$/ and /users/:id',
      'in url(/assets/a.png) or /@fs/x/a.ts',
      'from //cdn.example.com/a.js and \\\\srv\\share\\a.js',
      'at file:///etc/hosts.',
    ].join('\n');
    expect(displayPaths(text, '/home/jane/app')).toBe(text);
  });

  it('keeps a path on another Windows drive as written', () => {
    expect(displayPaths('at D:\\lib\\Card.vue.', 'C:\\Users\\Jane\\app')).toBe(
      'at D:\\lib\\Card.vue.'
    );
  });

  it('keeps the punctuation after a path and in it, however long', () => {
    const dots = '.'.repeat(200_000);
    expect(displayPaths(`At /project/a${dots}b${dots}`, '/project')).toBe(`At ./a${dots}b${dots}`);
  });

  it('shows Windows paths the same way, with a drive or a server', () => {
    const cwd = 'C:\\Users\\Jane\\app';
    expect(
      displayPaths(
        'failed at C:\\Users\\Jane\\app\\src\\Card.vue, from C:/Users/Jane/app/node_modules/ui/index.js and \\\\server\\share\\node_modules\\kit\\a.js.',
        cwd
      )
    ).toBe('failed at ./src/Card.vue, from ui/index.js and kit/a.js.');
  });
});

describe('a stories file the addon cannot read', () => {
  it('names the file once, as the index does, also outside of the project', () => {
    expect(
      csfCacheError(
        '../out/A.stories.vue',
        new VueCsfError('/out/A.stories.vue', 'every <Story> needs a name'),
        '/project'
      ).message
    ).toBe('[@storybook/addon-vue-csf] ../out/A.stories.vue: every <Story> needs a name');
  });

  it('restores a path with `$` replacement patterns as it is', () => {
    const { restore } = createRestore({
      replacements: [['/cache/A.stories.ts', "/project/$&$'/A.stories.vue"]],
      cachePaths: [],
      importPath: './A.stories.vue',
      cwd: '/project',
    });
    expect(restore('at /cache/A.stories.ts')).toBe("at /project/$&$'/A.stories.vue");
  });

  it('writes a path with `$` replacement patterns as it is', () => {
    expect(
      csfCacheError(
        "./src/$&$'.stories.vue",
        new VueCsfError("/project/src/$&$'.stories.vue", 'every <Story> needs a name'),
        '/project'
      ).message
    ).toBe("[@storybook/addon-vue-csf] ./src/$&$'.stories.vue: every <Story> needs a name");
  });

  it('gives the same error from the docgen worker and the story-docs provider', async () => {
    const { root, restore } = project();
    try {
      const missing = entry('./src/Missing.stories.vue');
      const docgen = await createDocgenProvider()(async () => undefined)({ entry: missing });
      const storyDocs = await (
        await createVueCsfStoryDocsProvider()({ extract: async () => undefined }, {
          presets: { apply: async () => [{ moduleSpecifier: DOCGEN_WORKER }] },
        } as never)
      ).extract({ entry: missing });
      expect(docgen?.error).toEqual(storyDocs?.error);
      expect(docgen).toMatchObject({ id: 'card', path: './src/Missing.stories.vue' });
      expect(docgen?.error?.message).toContain('./src/Missing.stories.vue');
      expect(docgen?.error?.message).not.toContain(root);
    } finally {
      restore();
    }
  });
});

describe('the story-docs provider', () => {
  const options = {
    presets: { apply: async () => [{ moduleSpecifier: DOCGEN_WORKER }] },
  } as never;
  /** A renderer's provider that says which file it was given. */
  const payloadFor = async ({ entry: given }: { entry: IndexEntry }) =>
    ({
      id: 'card',
      name: (given as { importPath: string }).importPath,
      path: (given as { importPath: string }).importPath,
      stories: {},
    }) as StoryDocsPayload;
  const CACHE_FILE = /addon-vue-csf\/[\w-]+\/src\/Card\.stories\.vue\.stories\.ts$/;

  it('wraps `extract` of the renderer and keeps what else its provider has', async () => {
    const { restore } = project();
    try {
      const provider = await createVueCsfStoryDocsProvider()(
        { extract: payloadFor, printHole: '/renderer/print-hole.js' },
        options
      );
      expect(provider.printHole).toBe('/renderer/print-hole.js');
      const payload = await provider.extract({ entry: entry('./src/Card.stories.vue') });
      expect(payload?.name).toMatch(CACHE_FILE);
      expect(payload?.path).toBe('./src/Card.stories.vue');
    } finally {
      restore();
    }
  });
});

describe('finishStoryDocs', () => {
  it('gives the warnings of a story that has no snippet', async () => {
    const { restore } = project({
      'src/Local.stories.vue': sfc(
        `import Card from './Card.vue';\nconst heading = 'H';\nconst { Story } = preview.meta({ component: Card });`,
        '<Story name="One"><template #template><Card :heading="heading" /></template></Story>'
      ),
    });
    try {
      const cache = await writeCsfCacheFile('./src/Local.stories.vue');
      const finished = finishStoryDocs(
        {
          id: 'local',
          name: 'Card',
          path: cache.cacheImportPath,
          stories: { 'local--one': { id: 'local--one', name: 'One', warning: 'No snippet.' } },
        },
        cache,
        { title: 'Local' }
      );
      expect(finished.stories['local--one']).toMatchInlineSnapshot(`
        {
          "id": "local--one",
          "name": "One",
          "warning": "No snippet. The snippet uses \`heading\` from the stories file, which it does not declare.",
        }
      `);
    } finally {
      restore();
    }
  });

  it('restores the paths in the template of a snippet, and drops it for a snippet of its own', async () => {
    const { root, restore } = project();
    try {
      const cache = await writeCsfCacheFile('./src/Card.stories.vue');
      const template = [
        `<script lang="ts" setup>\nimport Card from '${root}/src/Card.vue';\n</script>\n\n<template>\n  <Card`,
        { kind: 'attr', arg: 'heading', text: ' heading="x"', space: ' ' },
        ' />\n</template>',
      ];
      const snippet = template
        .map((segment) => (typeof segment === 'string' ? segment : segment.text))
        .join('');
      const stories = {
        'card--a': { id: 'card--a', name: 'A', snippet, template },
        'card--static': { id: 'card--static', name: 'Static', snippet, template },
      } as unknown as StoryDocsPayload['stories'];
      const payload = { id: 'card', name: 'Card', path: cache.cacheImportPath, stories };

      const kept = finishStoryDocs(payload, cache, { title: 'Card' }).stories;
      expect(kept['card--a']).toMatchInlineSnapshot(`
        {
          "id": "card--a",
          "name": "A",
          "snippet": "<script lang="ts" setup>
        import Card from './Card.vue';
        </script>

        <template>
          <Card heading="x" />
        </template>",
          "template": [
            "<script lang="ts" setup>
        import Card from './Card.vue';
        </script>

        <template>
          <Card",
            {
              "arg": "heading",
              "kind": "attr",
              "space": " ",
              "text": " heading="x"",
            },
            " />
        </template>",
          ],
        }
      `);
      // `as-child`: the addon's own snippet.
      expect(kept['card--static']).toMatchInlineSnapshot(`
        {
          "id": "card--static",
          "name": "Static",
          "snippet": "<script lang="ts" setup>
        import Card from './Card.vue';
        </script>

        <template>
          <Card heading="y" />
        </template>",
        }
      `);
    } finally {
      restore();
    }
  });

  describe('the snippet hook', () => {
    /** Story docs of two stories with the same live snippet, finished with `hook`, and what was logged. */
    async function hooked(hook: (text: string) => string | undefined) {
      const cache = await writeCsfCacheFile('./src/Card.stories.vue');
      const template = [
        `<script lang="ts" setup>\nimport Card from './Card.vue';\n</script>\n\n<template>\n  <Card`,
        { kind: 'attr', arg: 'heading', text: ' heading="x"', space: ' ' },
        ' />\n</template>',
      ];
      const snippet = template
        .map((segment) => (typeof segment === 'string' ? segment : segment.text))
        .join('');
      const stories = {
        'card--a': { id: 'card--a', name: 'A', snippet, template },
        'card--b': { id: 'card--b', name: 'B', snippet, template },
      } as unknown as StoryDocsPayload['stories'];
      const payload = { id: 'card', name: 'Card', path: cache.cacheImportPath, stories };
      const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
      try {
        const story = finishStoryDocs(payload, cache, { title: 'Card', hook }).stories['card--a']!;
        return {
          ...story,
          ...(story.template && { template: formatTemplate(story.template as SnippetTemplate) }),
          logged: warn.mock.calls.map(([message]) => message),
        };
      } finally {
        warn.mockRestore();
      }
    }

    it('carries a change between two args over to the template, which keeps the snippet live', async () => {
      const { restore } = project();
      try {
        expect(await hooked((text) => text.replace(/^<script[^]*?<\/script>\n\n/, '')))
          .toMatchInlineSnapshot(`
            {
              "id": "card--a",
              "logged": [],
              "name": "A",
              "snippet": "<template>
              <Card heading="x" />
            </template>",
              "template": "<template>
              <Card⟦attr heading ~" "⟫ heading="x"⟧ />
            </template>",
            }
          `);
        expect(await hooked((text) => `<!-- Card -->\n${text}`)).toMatchInlineSnapshot(`
          {
            "id": "card--a",
            "logged": [],
            "name": "A",
            "snippet": "<!-- Card -->
          <script lang="ts" setup>
          import Card from './Card.vue';
          </script>

          <template>
            <Card heading="x" />
          </template>",
            "template": "<!-- Card -->
          <script lang="ts" setup>
          import Card from './Card.vue';
          </script>

          <template>
            <Card⟦attr heading ~" "⟫ heading="x"⟧ />
          </template>",
          }
        `);
      } finally {
        restore();
      }
    });

    it('runs on each code part of the template when the change spans an arg', async () => {
      const { restore } = project();
      try {
        expect(await hooked((text) => text.replaceAll('template>', 'Template>')))
          .toMatchInlineSnapshot(`
            {
              "id": "card--a",
              "logged": [],
              "name": "A",
              "snippet": "<script lang="ts" setup>
            import Card from './Card.vue';
            </script>

            <Template>
              <Card heading="x" />
            </Template>",
              "template": "<script lang="ts" setup>
            import Card from './Card.vue';
            </script>

            <Template>
              <Card⟦attr heading ~" "⟫ heading="x"⟧ />
            </Template>",
            }
          `);
      } finally {
        restore();
      }
    });

    it('drops the template and logs once when its code parts do not give the snippet', async () => {
      const { restore } = project();
      try {
        expect(await hooked((text) => text.replace('<Card heading="x" />', '<Card title="x" />')))
          .toMatchInlineSnapshot(`
            {
              "id": "card--a",
              "logged": [
                "The Vue CSF snippet hook changed snippets of ./src/Card.stories.vue that update with the controls; these do not update anymore. Their templates cannot follow the change: "A", "B".",
              ],
              "name": "A",
              "snippet": "<script lang="ts" setup>
            import Card from './Card.vue';
            </script>

            <template>
              <Card title="x" />
            </template>",
            }
          `);
      } finally {
        restore();
      }
    });

    it('drops the template and logs the error when the hook throws on a code part', async () => {
      const { restore } = project();
      try {
        expect(
          await hooked((text) => {
            if (!text.startsWith('<script')) throw new Error('not a whole snippet');
            return text.replace('<Card heading="x" />', '<Card title="x" />');
          })
        ).toMatchInlineSnapshot(`
          {
            "id": "card--a",
            "logged": [
              "The Vue CSF snippet hook changed snippets of ./src/Card.stories.vue that update with the controls; these do not update anymore. The hook failed on a part of their templates: "A" (not a whole snippet), "B" (not a whole snippet).",
            ],
            "name": "A",
            "snippet": "<script lang="ts" setup>
          import Card from './Card.vue';
          </script>

          <template>
            <Card title="x" />
          </template>",
          }
        `);
      } finally {
        restore();
      }
    });
  });

  it('restores the stories file, adds the warnings, uses its own as-child snippets and runs the hook', async () => {
    const { root, restore } = project();
    try {
      const cache = await writeCsfCacheFile('./src/Card.stories.vue');
      const payload: StoryDocsPayload = {
        id: 'card',
        name: 'Card',
        path: cache.cacheImportPath,
        stories: {
          'card--a': {
            id: 'card--a',
            name: 'A',
            description: 'First.',
            snippet: `<script lang="ts" setup>\nimport Card from '${root}/src/Card.vue';\n</script>\n\n<template>\n  <Card heading="x" />\n</template>`,
          },
          'card--static': {
            id: 'card--static',
            name: 'Static',
            warning: 'No static snippet: args.',
          },
        },
      };
      const hook = vi.fn<(snippet: string, context: unknown) => string>((snippet) =>
        snippet.replace(/^<script[^]*?<\/script>\n\n/, '')
      );
      const finished = finishStoryDocs(payload, cache, { title: 'Card', hook });
      expect(finished.path).toBe('./src/Card.stories.vue');
      expect(finished.stories['card--a']).toEqual({
        id: 'card--a',
        name: 'A',
        description: 'First.',
        snippet: '<template>\n  <Card heading="x" />\n</template>',
      });
      expect(hook.mock.calls[0]![1]).toEqual({
        story: { id: 'card--a', name: 'A', exportName: 'A' },
        importPath: './src/Card.stories.vue',
        componentName: 'Card',
        importStatement: "import Card from './Card.vue';",
      });
      expect(finished.stories['card--static']).toEqual({
        id: 'card--static',
        name: 'Static',
        snippet: '<template>\n  <Card heading="y" />\n</template>',
      });
    } finally {
      restore();
    }
  });

  it('keeps the snippet and warns when the hook throws', async () => {
    const { root, restore } = project();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    try {
      const cache = await writeCsfCacheFile('./src/Card.stories.vue');
      const snippet = `<script lang="ts" setup>\nimport Card from '${root}/src/Card.vue';\n</script>\n\n<template>\n  <Card heading="x" />\n</template>`;
      const finished = finishStoryDocs(
        {
          id: 'card',
          name: 'Card',
          path: cache.cacheImportPath,
          stories: { 'card--a': { id: 'card--a', name: 'A', snippet } },
        },
        cache,
        {
          title: 'Card',
          hook: () => {
            throw new Error('boom');
          },
        }
      );
      expect(finished.stories['card--a']!.snippet).toBe(cache.restore(snippet));
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toMatch(/"A" \(A\) of \.\/src\/Card\.stories\.vue.*boom/);
    } finally {
      warn.mockRestore();
      restore();
    }
  });

  it('matches stories by the `id` of the meta when it has one', async () => {
    const { restore } = project({
      'src/Id.stories.vue': sfc(
        `import Card from './Card.vue';\nconst { Story } = preview.meta({ id: 'fixed', title: 'Renamed', component: Card });`,
        '<Story name="One" as-child><Card heading="1" /></Story>'
      ),
    });
    try {
      const cache = await writeCsfCacheFile('./src/Id.stories.vue');
      const finished = finishStoryDocs(
        {
          id: 'fixed',
          name: 'Card',
          path: cache.cacheImportPath,
          stories: { 'fixed--one': { id: 'fixed--one', name: 'One', warning: 'No snippet.' } },
        },
        cache,
        { title: 'Renamed' }
      );
      expect(finished.stories['fixed--one']!.snippet).toContain('<Card heading="1" />');
    } finally {
      restore();
    }
  });

  it('matches stories by id', async () => {
    const { restore } = project({
      'src/Same.stories.vue': sfc(
        `import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card });`,
        '<Story name="One" export-name="First" as-child><Card heading="1" /></Story>\n<Story name="Two" export-name="Second" as-child><Card heading="2" /></Story>'
      ),
    });
    try {
      const cache = await writeCsfCacheFile('./src/Same.stories.vue');
      const hook =
        vi.fn<(snippet: string, context: { story: { exportName?: string } }) => undefined>();
      const finished = finishStoryDocs(
        {
          id: 'same',
          name: 'Card',
          path: cache.cacheImportPath,
          stories: {
            'same--first': { id: 'same--first', name: 'One', warning: 'No static snippet.' },
            'same--second': { id: 'same--second', name: 'Two', warning: 'No static snippet.' },
          },
        },
        cache,
        { title: 'Same', hook }
      );
      expect(finished.stories['same--first']!.snippet).toContain('<Card heading="1" />');
      expect(finished.stories['same--second']!.snippet).toContain('<Card heading="2" />');
      expect(hook.mock.calls.map(([, context]) => context.story.exportName)).toEqual([
        'First',
        'Second',
      ]);
    } finally {
      restore();
    }
  });
});
