import { describe, expect, it } from 'vite-plus/test';

import { analyze, exportNames, metaScript, sfc } from './__test__/helpers.ts';

describe('the stories of the template', () => {
  it('reads the name, the tags and the slots of each `<Story>`', () => {
    const { stories, hasTemplate } = analyze(
      sfc(
        metaScript,
        `<Story name="With icon" :tags="['a', 'b']">x<template #badge>y</template></Story><Story export-name="Other" extend="With icon" />`
      )
    );
    expect(hasTemplate).toBe(false);
    expect(stories).toEqual([
      {
        name: 'With icon',
        exportName: 'WithIcon',
        extend: undefined,
        tags: ['a', 'b'],
        asChild: undefined,
        slots: ['default', 'badge'],
      },
      {
        name: undefined,
        exportName: 'Other',
        extend: 'With icon',
        tags: [],
        asChild: undefined,
        slots: [],
      },
    ]);
  });

  it('keeps `as-child` absent, true and false apart', () => {
    const { stories } = analyze(
      sfc(
        metaScript,
        '<Story name="A" /><Story name="B" as-child /><Story name="C" :as-child="false" extend="B" /><Story name="D" :as-child="true" />'
      )
    );
    expect(stories.map((story) => story.asChild)).toEqual([undefined, true, false, true]);
  });

  it('gives one slot when the slot is on the `<Story>` tag', () => {
    const { stories } = analyze(
      sfc(
        metaScript,
        '<Story name="A" #template="{ args }">x</Story><Story name="B" v-slot>y</Story>'
      )
    );
    expect(stories.map((story) => story.slots)).toEqual([['template'], ['default']]);
  });

  it('reads `as-child` written in camelCase or without a value', () => {
    const { stories } = analyze(
      sfc(metaScript, '<Story name="A" asChild /><Story name="B" as-child="" />')
    );
    expect(stories.map((story) => story.asChild)).toEqual([true, true]);
  });

  it('resolves <Story> tags the way Vue resolves `<script setup>` components', () => {
    const renamed = `import preview from './preview';\nconst { Story: MyStory } = preview.meta({});`;
    expect(
      exportNames(sfc(renamed, '<MyStory name="A" /><my-story name="B" /><myStory name="C" />'))
    ).toEqual(['A', 'B', 'C']);
    // `<s>` is the HTML element, not the `S` binding.
    const short = `import preview from './preview';\nconst { Story: S } = preview.meta({});`;
    const { stories } = analyze(sfc(short, '<S name="A"><s>struck</s></S>'));
    expect(stories).toMatchObject([{ exportName: 'A', slots: ['default'] }]);
  });

  it('reads `name` bound with a literal, in any form of v-bind', () => {
    expect(
      exportNames(
        sfc(metaScript, `<Story :name="'A'" /><Story v-bind:name="'B'" /><Story .name="'C'" />`)
      )
    ).toEqual(['A', 'B', 'C']);
  });

  it('keeps a binding that Vue does not pick over the story', () => {
    const script = `import preview from './preview';\nconst t = 1;\nconst { Story, Template: T } = preview.meta({});`;
    expect(analyze(sfc(script, '<T>x</T><Story name="A" />')).hasTemplate).toBe(true);
  });

  it('tells whether the file has a `<Template>`', () => {
    const script = `import preview from './preview';\nconst { Story, Template } = preview.meta({});`;
    expect(analyze(sfc(script, '<Template>x</Template><Story name="A" />')).hasTemplate).toBe(true);
  });

  it.each([
    [
      'a nested story',
      sfc(metaScript, '<Story name="B"><Story name="A" /></Story>'),
      /direct child/,
    ],
    [
      'an element at the root',
      sfc(metaScript, '<Story name="A" /><div>hi</div>'),
      /<div> is at the root/,
    ],
    [
      'text at the root',
      sfc(metaScript, '<Story name="A" />text'),
      /can only hold <Story> and comments/,
    ],
    [
      'text at the root, with the names of the file',
      sfc(
        `import preview from './preview';\nconst { Story: S, Template: T } = preview.meta({});`,
        '<S name="A" />text'
      ),
      /can only hold <S>, <T> and comments/,
    ],
    [
      'a tag Vue resolves to another binding',
      sfc(
        `import preview from './preview';\nimport story from './story.vue';\nconst { Story } = preview.meta({});`,
        '<story name="A" />'
      ),
      /<story> is not <Story>: Vue resolves it to `story`.*Write <Story>, or rename `story`/,
    ],
    [
      'a kebab-case tag Vue resolves to another binding',
      sfc(
        `import preview from './preview';\nconst myStory = 1;\nconst { Story: MyStory } = preview.meta({});`,
        '<my-story name="A" />'
      ),
      /<my-story> is not <MyStory>: Vue resolves it to `myStory`/,
    ],
    [
      'v-else on a story',
      sfc(metaScript, '<Story v-if="x" name="A" /><Story v-else name="B" />'),
      /v-if/,
    ],
    ['v-show on a story', sfc(metaScript, '<Story v-show="x" name="A" />'), /v-show/],
    [
      'a story in the `<Template>`',
      sfc(
        `import preview from './preview';\nconst { Story, Template } = preview.meta({});`,
        '<Template><Story name="A" /></Template>'
      ),
      /direct child/,
    ],
    [
      'a native element named like the binding',
      sfc(
        `import preview from './preview';\nconst { Story: S } = preview.meta({});`,
        '<s name="A" />'
      ),
      /<s> is at the root/,
    ],
    ['v-if on a story', sfc(metaScript, '<Story v-if="x" name="A" />'), /v-if/],
    ['v-for on a story', sfc(metaScript, '<Story v-for="x in 2" name="A" />'), /v-for/],
    [
      'an empty binding',
      sfc(metaScript, '<Story :name="" />'),
      /a\.stories\.vue:6:15: `` is not an expression: Unexpected token/,
    ],
    [
      'a text value for as-child',
      sfc(metaScript, '<Story name="A" as-child="false" />'),
      /cannot have a text value/,
    ],
    [
      'a dynamic slot name',
      sfc(metaScript, '<Story name="A"><template #[slot]>x</template></Story>'),
      /dynamic slot name \(`#\[slot\]`\)/,
    ],
    [
      'a dynamic slot name on the tag',
      sfc(metaScript, '<Story name="A" #[slot]>x</Story>'),
      /dynamic slot name/,
    ],
    [
      'a template in another file',
      `<script setup lang="ts">\n${metaScript}\n</script>\n<template src="./a.html" />\n`,
      /must be plain HTML/,
    ],
    ['a dynamic name', sfc(metaScript, '<Story :name="x" />'), /must be static/],
    ['a name in the short form of v-bind', sfc(metaScript, '<Story :name />'), /must be static/],
    [
      'v-bind without an argument',
      sfc(metaScript, `<Story name="A" v-bind="{ tags: ['x'] }" />`),
      /`v-bind` without an argument/,
    ],
    [
      'v-bind with a dynamic argument',
      sfc(metaScript, '<Story name="A" v-bind:[key]="x" />'),
      /dynamic argument/,
    ],
    ['no name', sfc(metaScript, '<Story />'), /`name` or an `export-name`/],
    [
      'dynamic story tags',
      sfc(metaScript, '<Story name="A" :tags="tags" />'),
      /`tags` of <Story> "A"/,
    ],
    [
      'tags in the short form of v-bind',
      sfc(metaScript, '<Story name="A" :tags />'),
      /`tags` of <Story> "A"/,
    ],
    [
      'tags set with v-model',
      sfc(metaScript, '<Story name="A" v-model:tags="tags" />'),
      /`v-model` is not allowed on <Story>/,
    ],
    [
      'two `<Template>`',
      sfc(
        `import preview from './preview';\nconst { Story, Template } = preview.meta({});`,
        '<Template>a</Template><Template>b</Template><Story name="A" />'
      ),
      /only one <Template>/,
    ],
    [
      'a name set as an attribute and bound',
      sfc(metaScript, `<Story name="A" :name="'B'" />`),
      /a <Story> sets `name` twice/,
    ],
    [
      'an export name written in two cases',
      sfc(metaScript, '<Story export-name="A" exportName="B" />'),
      /a <Story> sets `export-name` twice/,
    ],
    ['a blank name', sfc(metaScript, '<Story name="  " />'), /`name` of a <Story> cannot be blank/],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(message);
  });
});

describe('the place of an error in the template', () => {
  const at = (line: number, column: number) =>
    expect.objectContaining({ loc: { file: 'a.stories.vue', line, column } });

  it('is the element that breaks a rule', () => {
    const source = sfc(metaScript, '<Story name="A" />\n<div>\n  <Story name="B" />\n</div>');
    expect(() => analyze(source)).toThrow(at(7, 0));
    expect(() => analyze(source)).toThrow(
      /^\[@storybook\/addon-vue-csf\] a\.stories\.vue:7:1: <div> is at the root/
    );
  });

  it('is the first character of text at the root', () => {
    expect(() => analyze(sfc(metaScript, '<Story name="A" />\n  stray text'))).toThrow(at(7, 2));
  });

  it('is the attribute that breaks a rule', () => {
    expect(() => analyze(sfc(metaScript, '<Story name="A"\n  :tags="tags" />'))).toThrow(at(7, 2));
  });

  it('is the token an expression cannot be parsed at', () => {
    const source = sfc(metaScript, `<Story name="A"\n  :tags="['a' 'b']" />`);
    expect(() => analyze(source)).toThrow(at(7, 14));
    expect(() => analyze(source)).toThrow(
      /a\.stories\.vue:7:15: the file is not a valid Vue SFC: Error parsing JavaScript expression: Unexpected token, expected ","$/
    );
    const multiline = sfc(metaScript, `<Story name="A"\n  :tags="[\n'a' +\n]" />`);
    expect(() => analyze(multiline)).toThrow(at(9, 0));
  });
});
