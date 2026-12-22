import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

import '@storybook/vue3/internal/register-print-hole';

import { buildStoryDocsPayload } from '@storybook/vue3/internal/docgen';
import { fileURLToPath } from 'mlly';
import { join } from 'pathe';
import {
  fillTemplate,
  formatTemplate,
  getPrintHole,
  type SnippetTemplate,
} from 'storybook/internal/docs-tools';
import type { DocgenMiddleware, IndexEntry } from 'storybook/internal/types';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';

import { sfcToCsfSource } from './compiler/csf-source.ts';
import { createVueCsfStoryDocsProvider, DOCGEN_WORKER } from './story-docs.ts';
import { createDocgenProvider } from './worker.ts';

const FIXTURES = fileURLToPath(new URL('./__fixtures__', import.meta.url));
const STORIES_FILE = 'input.stories.vue';
const fixtures = readdirSync(FIXTURES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(FIXTURES, entry.name, STORIES_FILE)))
  .map((entry) => entry.name)
  .sort();

const cache = realpathSync(mkdtempSync(join(tmpdir(), 'vue-csf-fixtures-')));
vi.mock('storybook/internal/common', async (importOriginal) => ({
  ...(await importOriginal<typeof import('storybook/internal/common')>()),
  resolvePathInStorybookCache: (name: string) => join(cache, name),
}));

const cwd = process.cwd();
beforeAll(() => process.chdir(FIXTURES));
afterAll(() => {
  process.chdir(cwd);
  rmSync(cache, { recursive: true, force: true });
});

// The renderer's docgen worker has no types of its own.
const vueDocgenWorker: { createDocgenProvider: () => DocgenMiddleware } = await import(
  '@storybook/vue3/internal/docgen-worker' as string
);

// The docgen worker and the story-docs provider of the addon, each around the Vue renderer's own.
const docgen = createDocgenProvider()(
  vueDocgenWorker.createDocgenProvider()(async () => undefined)
);
const storyDocs = async (entry: IndexEntry) => {
  const provider = await createVueCsfStoryDocsProvider()(
    {
      extract: (input) =>
        buildStoryDocsPayload(input, { readDocgen: () => docgen({ entry: input.entry }) }),
    },
    { presets: { apply: async () => [{ moduleSpecifier: DOCGEN_WORKER }] } } as never
  );
  return provider.extract({ entry });
};

const titleOf = (fixture: string) =>
  /title: ['`]([^'`]+)['`]/.exec(readFileSync(join(FIXTURES, fixture, STORIES_FILE), 'utf8'))![1]!;
const entryOf = (fixture: string): IndexEntry =>
  ({
    type: 'story',
    subtype: 'story',
    id: `${fixture}--story`,
    name: 'Story',
    title: titleOf(fixture),
    importPath: `./${fixture}/${STORIES_FILE}`,
    exportName: 'Story',
    tags: [],
  }) as IndexEntry;

describe.each(fixtures)('%s', (fixture) => {
  const snapshot = (name: string) => join(FIXTURES, fixture, name);

  it('writes the CSF text the Vue renderer reads', async () => {
    const source = readFileSync(snapshot(STORIES_FILE), 'utf8');
    await expect(sfcToCsfSource(source, snapshot(STORIES_FILE)).code).toMatchFileSnapshot(
      snapshot('csf.snapshot')
    );
  });

  it('gives the docgen of the component', async () => {
    const { vueComponentMeta: _raw, ...payload } = (await docgen({ entry: entryOf(fixture) }))!;
    await expect(payload).toMatchFileSnapshot(snapshot('docgen.snapshot'));
  });

  it('gives the story docs, with the template of each live snippet', async () => {
    const payload = await storyDocs(entryOf(fixture));
    const stories = Object.fromEntries(
      Object.entries(payload!.stories).map(([id, { snippet: _snippet, template, ...story }]) => [
        id,
        { ...story, ...(template && { template: formatTemplate(template as SnippetTemplate) }) },
      ])
    );
    await expect({ ...payload, stories }).toMatchFileSnapshot(snapshot('story-docs.snapshot'));
  });

  it('gives the snippet of each story', async () => {
    const payload = await storyDocs(entryOf(fixture));
    const snippets = Object.values(payload!.stories)
      .map(({ name, snippet }) => `<!-- ${name} -->\n${snippet ?? '<!-- no snippet -->'}\n`)
      .join('\n');
    await expect(snippets).toMatchFileSnapshot(snapshot('snippets.snapshot'));
  });
});

it('fills the template of a snippet with the args that changed', async () => {
  const payload = await storyDocs(entryOf('args'));
  const changes = { args: { label: 'Changed', disabled: true }, unset: ['size'] };
  const snippets = Object.values(payload!.stories)
    .map(
      ({ name, template }) =>
        `<!-- ${name} -->\n${fillTemplate(template as SnippetTemplate, changes, getPrintHole()!)}\n`
    )
    .join('\n');
  await expect(snippets).toMatchFileSnapshot(join(FIXTURES, 'args', 'live-snippets.snapshot'));
});
