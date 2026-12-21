import { describe, expect, it } from 'vite-plus/test';

import { analyze, exportNames, metaScript, sfc } from './__test__/helpers.ts';
import { orderByParents, parentsOf, storyTags } from './stories.ts';

describe('export names', () => {
  it('come from the story names, in any script', () => {
    expect(
      exportNames(
        sfc(metaScript, '<Story name="With icon" /><Story name="Größe" /><Story name="ボタン" />')
      )
    ).toEqual(['WithIcon', 'Größe', 'ボタン']);
  });

  it.each([
    [
      'a name giving an invalid export name',
      '<Story name="404" />',
      /Add an `export-name`.*export-name="Story404"/,
    ],
    [
      'a name whose suggested export name the script takes',
      '<Story name="🚀" />',
      /Add an `export-name`.*export-name="MyStory"/,
    ],
    [
      'a name whose suggested export name another story takes',
      '<Story name="🚀" /><Story name="B" export-name="MyStory" />',
      /Add an `export-name`.*export-name="MyStory2"/,
    ],
    [
      'a reserved word',
      '<Story name="A" export-name="delete" />',
      /`export-name` "delete" is a reserved word/,
    ],
    [
      'an `export-name` that is not an identifier',
      '<Story name="A" export-name="a-b" />',
      /`export-name` "a-b" is not a valid JavaScript identifier/,
    ],
    [
      'an internal name',
      '<Story export-name="__namedExportsOrder" />',
      /reserved for the code the addon generates/,
    ],
    ['an addon-internal prefix', '<Story export-name="__vueCsf_meta" />', /reserved for the code/],
    ['`__esModule`', '<Story export-name="__esModule" />', /not read as a story/],
    ['`__proto__`', '<Story export-name="__proto__" />', /cannot be used as a story export name/],
    ['a name without a letter or a digit', '<Story export-name="$" />', /no letter or digit/],
    ['duplicate export names', '<Story name="A b" /><Story name="a B" />', /export name "AB"/],
    [
      'duplicate names',
      '<Story name="A" export-name="X" /><Story name="A" export-name="Y" />',
      /two stories have the name "A"/,
    ],
    [
      'a name that is the export name of another story',
      '<Story name="Foo" export-name="Bar" /><Story name="Bar" export-name="Baz" />',
      /"Bar" is the name of a story and the export name of another one/,
    ],
    [
      'export names that give the same story id',
      '<Story export-name="FooBar" /><Story export-name="fooBar" />',
      /"FooBar" and "fooBar" give the same story id \("foo-bar"\)/,
    ],
  ])('rejects %s', (_, template, message) => {
    expect(() => analyze(sfc(metaScript, template))).toThrow(message);
  });
});

describe('export names and the script', () => {
  const script = (extra: string) =>
    `import preview from './preview';\n${extra}\nconst { Story, Template: T } = preview.meta({});`;

  it.each([
    ['an import', `import Button from './Button.vue';`, '<Story name="Button" />', 'Button'],
    [
      'a named import',
      `import { a as Primary } from './a';`,
      '<Story name="Primary" />',
      'Primary',
    ],
    ['the preview', '', '<Story export-name="preview" />', 'preview'],
    ['the Story component', '', '<Story export-name="Story" />', 'Story'],
    ['the Template component', '', '<Story export-name="T" />', 'T'],
    ['a variable', 'const { Counter } = { Counter: 1 };', '<Story name="Counter" />', 'Counter'],
    ['a function', 'function Disabled() {}', '<Story name="Disabled" />', 'Disabled'],
  ])('rejects an export name that is %s of `<script setup>`', (_, extra, template, name) => {
    expect(() => analyze(sfc(script(extra), template))).toThrow(
      new RegExp(`the script already imports or declares \`${name}\`.*export-name="${name}Story"`)
    );
  });

  it('rejects an export name that the plain `<script>` declares', () => {
    const source = `<script lang="ts">\nconst Shared = 1;\n</script>\n${sfc(metaScript, '<Story name="Shared" />')}`;
    expect(() => analyze(source)).toThrow(/already imports or declares `Shared`/);
  });

  it('allows the name of a type', () => {
    const extra = `import type { Primary } from './types';\ninterface Other {}\ntype Third = 1;`;
    expect(
      exportNames(
        sfc(script(extra), '<Story name="Primary" /><Story name="Other" /><Story name="Third" />')
      )
    ).toEqual(['Primary', 'Other', 'Third']);
  });
});

describe('extend', () => {
  const { stories } = analyze(
    sfc(
      metaScript,
      `<Story name="C" extend="B" :tags="['c']" /><Story name="A" :tags="['a']" /><Story name="B" extend="A" :tags="['b']" />`
    )
  );
  const [c] = stories;

  it('puts each story after the one it extends', () => {
    expect(orderByParents(stories).map((story) => story.exportName)).toEqual(['A', 'B', 'C']);
  });

  it('gives the stories a story extends, nearest first', () => {
    expect(parentsOf(c!, stories).map((story) => story.exportName)).toEqual(['B', 'A']);
  });

  it('puts the tags of the extended stories first', () => {
    expect(storyTags(c!, stories)).toEqual(['a', 'b', 'c']);
  });

  it('takes a name or an export name', () => {
    const {
      stories: [a, b, c],
    } = analyze(
      sfc(
        metaScript,
        '<Story name="First one" export-name="A" /><Story name="B" extend="First one" /><Story name="C" extend="A" />'
      )
    );
    expect(parentsOf(b!, [a!, b!, c!])).toEqual([a]);
    expect(parentsOf(c!, [a!, b!, c!])).toEqual([a]);
  });

  it('orders stories that were not checked, even with an extend loop', () => {
    const loop = [
      { exportName: 'A', extend: 'B', tags: [], slots: [] },
      { exportName: 'B', extend: 'A', tags: [], slots: [] },
    ];
    expect(orderByParents(loop).map((story) => story.exportName)).toEqual(['B', 'A']);
  });

  it.each([
    ['a story that extends itself', '<Story name="A" extend="A" />', /extends itself/],
    ['an unknown extend', '<Story name="A" extend="B" />', /not a story in this file/],
    [
      'an extend cycle',
      '<Story name="A" extend="B" /><Story name="B" extend="A" />',
      /extends itself/,
    ],
  ])('rejects %s', (_, template, message) => {
    expect(() => analyze(sfc(metaScript, template))).toThrow(message);
  });
});
