import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vite-plus/test';

import { indexVueCsf } from './indexer.ts';

const source = readFileSync(new URL('./__fixtures__/Button.stories.vue', import.meta.url), 'utf8');

describe('indexVueCsf', () => {
  it('indexes each story with its name, export name and tags', () => {
    expect(indexVueCsf(source, './src/Button.stories.vue', (title) => title ?? 'Button')).toEqual([
      {
        type: 'story',
        importPath: './src/Button.stories.vue',
        exportName: 'Primary',
        name: 'Primary',
        title: 'Atoms/Button',
        tags: ['autodocs', 'a', 'b'],
      },
      {
        type: 'story',
        importPath: './src/Button.stories.vue',
        exportName: 'WithIcon',
        name: 'With icon',
        title: 'Atoms/Button',
        tags: ['autodocs'],
      },
      {
        type: 'story',
        importPath: './src/Button.stories.vue',
        exportName: 'Counter',
        name: 'Counter',
        title: 'Atoms/Button',
        tags: ['autodocs'],
      },
      {
        type: 'story',
        importPath: './src/Button.stories.vue',
        exportName: 'Guidelines',
        name: 'Guidelines',
        title: 'Atoms/Button',
        tags: ['autodocs'],
      },
      {
        type: 'story',
        importPath: './src/Button.stories.vue',
        exportName: 'PrimaryDisabled',
        name: 'Primary disabled',
        title: 'Atoms/Button',
        tags: ['autodocs', 'a', 'b'],
      },
    ]);
  });

  it('passes the meta title to makeTitle', () => {
    const titles: (string | undefined)[] = [];
    indexVueCsf(source.replace("title: 'Atoms/Button',\n", ''), 'a.stories.vue', (title) => {
      titles.push(title);
      return 'Auto';
    });
    expect(titles).toEqual([undefined]);
  });

  it('gives the meta id to the stories', () => {
    const [entry] = indexVueCsf(
      source.replace("title: 'Atoms/Button',", "title: 'Atoms/Button',\n  id: 'custom-button',"),
      'a.stories.vue',
      () => 'Atoms/Button'
    );
    expect(entry).toMatchObject({ metaId: 'custom-button' });
  });
});
