import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { join } from 'pathe';
import type { IndexEntry } from 'storybook/internal/types';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { wrapProvider } from './provider-shape.ts';
import { createVueCsfStoryDocsProvider, DOCGEN_WORKER } from './story-docs.ts';
import { createDocgenProvider } from './worker.ts';

vi.mock('storybook/internal/common', async (importOriginal) => ({
  ...(await importOriginal<typeof import('storybook/internal/common')>()),
  resolvePathInStorybookCache: (name: string) =>
    join(process.cwd(), 'node_modules/.cache/test', name),
}));

type Settled = PromiseSettledResult<{ path: string; error?: { name: string } } | undefined>;
/** A provider as Storybook 11.1 calls it: a list of inputs, one settled result for each. */
type Batch = (inputs: readonly { entry: IndexEntry; detail?: string }[]) => Promise<Settled[]>;

const temporary: string[] = [];
afterEach(() => {
  temporary.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true }));
});

/** A project with one stories file; the working directory is its root while the test runs. */
function project() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'vue-csf-shape-')));
  temporary.push(root);
  mkdirSync(join(root, 'src'));
  writeFileSync(
    join(root, 'src/Card.stories.vue'),
    `<script setup lang="ts">\nimport preview from '#.storybook/preview';\nimport Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card });\n</script>\n<template>\n<Story name="A" />\n</template>\n`
  );
  const cwd = process.cwd();
  process.chdir(root);
  return () => process.chdir(cwd);
}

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

const CACHE_FILE = /addon-vue-csf\/[\w-]+\/src\/Card\.stories\.vue\.stories\.ts$/;
const INPUTS = [
  { entry: entry('./src/Other.stories.ts') },
  { entry: entry('./src/Missing.stories.vue') },
  { entry: entry('./src/Card.stories.vue'), detail: 'basic' },
  { entry: entry('./src/Throws.stories.ts') },
];

describe('wrapProvider', () => {
  const prepare = async (input: number) => {
    if (input === 0) throw new Error('cannot prepare');
    if (input === 1) return { payload: 'own' };
    if (input === 2) return { input: 20 };
    return { input: input * 10, finish: (payload: string) => `${payload}!` };
  };

  it('wraps a provider called with one input', async () => {
    const next = vi.fn<(input: number) => Promise<string | undefined>>(async (input) =>
      input === 40 ? undefined : `next ${input}`
    );
    const provider = wrapProvider<number, string>(next, prepare);
    expect(await provider(1)).toBe('own');
    expect(await provider(2)).toBe('next 20');
    expect(await provider(3)).toBe('next 30!');
    expect(await provider(4)).toBeUndefined();
    await expect(provider(0)).rejects.toThrow('cannot prepare');
    expect(next.mock.calls).toEqual([[20], [30], [40]]);
  });

  it('wraps a provider called with a list, in one call to the next provider', async () => {
    const next = vi.fn<
      (inputs: readonly number[]) => Promise<PromiseSettledResult<string | undefined>[]>
    >(async (inputs) =>
      inputs.map((input): PromiseSettledResult<string | undefined> =>
        input === 50
          ? { status: 'rejected', reason: 'next failed' }
          : { status: 'fulfilled', value: input === 40 ? undefined : `next ${input}` }
      )
    );
    const provider = wrapProvider<number, string>(next, prepare);
    expect(await provider([3, 0, 1, 5, 2, 4])).toEqual([
      { status: 'fulfilled', value: 'next 30!' },
      { status: 'rejected', reason: new Error('cannot prepare') },
      { status: 'fulfilled', value: 'own' },
      { status: 'rejected', reason: 'next failed' },
      { status: 'fulfilled', value: 'next 20' },
      { status: 'fulfilled', value: undefined },
    ]);
    expect(next.mock.calls).toEqual([[[30, 50, 20, 40]]]);
  });

  it('does not call the next provider when no input of a list is passed on', async () => {
    const next = vi.fn<() => Promise<never>>();
    expect(await wrapProvider<number, string>(next, prepare)([1, 1])).toHaveLength(2);
    expect(await wrapProvider<number, string>(next, prepare)([])).toEqual([]);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('with the list of inputs of Storybook 11.1', () => {
  /** A renderer's provider that says which file it was given, and fails on one. */
  const renderer = vi.fn<Batch>(async (inputs) =>
    inputs.map(({ entry: given }): Settled => {
      const { importPath } = given as { importPath: string };
      return importPath.includes('Throws')
        ? { status: 'rejected', reason: new Error('renderer failed') }
        : {
            status: 'fulfilled',
            value: { name: 'Card', path: importPath, stories: {}, jsDocTags: {} } as never,
          };
    })
  );
  afterEach(() => renderer.mockClear());

  /** What the results and the call to the renderer say. */
  const summary = (results: Settled[]) => {
    const [given] = renderer.mock.calls[0]!;
    return {
      calls: renderer.mock.calls.length,
      given: given.map(({ entry: e }) => (e as { importPath: string }).importPath),
      detail: given[1]!.detail,
      results: results.map((result) =>
        result.status === 'fulfilled'
          ? (result.value?.error?.name ?? result.value?.path)
          : String(result.reason)
      ),
    };
  };
  // One call to the renderer, without the stories file that could not be read.
  const EXPECTED = {
    calls: 1,
    given: ['./src/Other.stories.ts', expect.stringMatching(CACHE_FILE), './src/Throws.stories.ts'],
    detail: 'basic',
    results: [
      './src/Other.stories.ts',
      'Vue CSF stories file could not be read',
      './src/Card.stories.vue',
      'Error: renderer failed',
    ],
  };

  it('the docgen worker gives one result for each input', async () => {
    const restore = project();
    try {
      const docgen = createDocgenProvider()(renderer as never) as unknown as Batch;
      expect(summary(await docgen(INPUTS))).toEqual(EXPECTED);
    } finally {
      restore();
    }
  });

  it('the story-docs provider gives one result for each input', async () => {
    const restore = project();
    try {
      const provider = await createVueCsfStoryDocsProvider()({ extract: renderer as never }, {
        presets: { apply: async () => [{ moduleSpecifier: DOCGEN_WORKER }] },
      } as never);
      expect(summary(await (provider.extract as unknown as Batch)(INPUTS))).toEqual(EXPECTED);
    } finally {
      restore();
    }
  });
});
