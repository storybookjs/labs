import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vite-plus/test';

import { analyze, exportNames, metaScript, sfc } from './__test__/helpers.ts';
import { analyzeVueCsf } from './index.ts';

const fixture = readFileSync(
  new URL('../../__fixtures__/Button.stories.vue', import.meta.url),
  'utf8'
);

describe('analyzeVueCsf', () => {
  it('reads the meta and the stories of a stories file', () => {
    const statementStart = fixture.indexOf('const { Story');
    const statementEnd = fixture.indexOf('});', statementStart) + 3;
    expect(analyzeVueCsf(fixture, 'Button.stories.vue')).toMatchObject({
      metaStatement: {
        start: statementStart,
        end: statementEnd,
        pattern: {
          start: statementStart + 'const '.length,
          end: statementStart + 'const { Story, Template: T }'.length,
          text: '{ Story, Template: T }',
        },
        receiver: {
          start: fixture.indexOf('preview.meta('),
          end: fixture.indexOf('preview.meta(') + 'preview'.length,
        },
      },
      meta: {
        previewLocal: 'preview',
        previewSource: '#.storybook/preview',
        previewImported: 'default',
        storyLocal: 'Story',
        templateLocal: 'T',
        title: 'Atoms/Button',
        tags: ['autodocs'],
        component: { local: 'Button', source: './Button.vue', imported: 'default' },
      },
      hasTemplate: true,
      stories: [
        {
          name: 'Primary',
          exportName: 'Primary',
          extend: undefined,
          tags: ['a', 'b'],
          asChild: undefined,
          slots: [],
        },
        {
          name: 'With icon',
          exportName: 'WithIcon',
          extend: undefined,
          tags: [],
          asChild: undefined,
          slots: ['default', 'badge'],
        },
        {
          name: 'Counter',
          exportName: 'Counter',
          extend: undefined,
          tags: [],
          asChild: undefined,
          slots: ['template'],
        },
        {
          name: undefined,
          exportName: 'Guidelines',
          extend: undefined,
          tags: [],
          asChild: true,
          slots: ['default'],
        },
        {
          name: 'Primary disabled',
          exportName: 'PrimaryDisabled',
          extend: 'Primary',
          tags: [],
          asChild: undefined,
          slots: [],
        },
      ],
    });
  });

  it('reads a JavaScript stories file', () => {
    expect(exportNames(sfc(metaScript, '<Story name="A b" />', 'js'))).toEqual(['AB']);
  });

  it.each([
    ['a file that is not a valid SFC', '<script setup>\nconst a = 1;\n', /not a valid Vue SFC/],
    ['no `<script setup>`', '<template><Story name="A" /></template>', /needs a `<script setup>`/],
    ['no template', `<script setup lang="ts">\n${metaScript}\n</script>\n`, /needs a `<template>`/],
    [
      'a pug template',
      `<script setup lang="ts">\n${metaScript}\n</script>\n<template lang="pug">\nStory(name="A")\n</template>\n`,
      /must be plain HTML/,
    ],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(message);
  });
  it('points at where the file stops being a valid SFC', () => {
    expect(() => analyze('<script setup>\nconst a = 1;\n')).toThrow(
      expect.objectContaining({
        message:
          '[@storybook/addon-vue-csf] a.stories.vue:1:1: the file is not a valid Vue SFC: Element is missing end tag.',
        loc: { file: 'a.stories.vue', line: 1, column: 0 },
      })
    );
  });
});
