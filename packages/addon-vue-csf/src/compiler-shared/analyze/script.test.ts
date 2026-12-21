import { describe, expect, it } from 'vite-plus/test';

import { analyze, metaScript, sfc } from './__test__/helpers.ts';

const withMeta = (input: string, before = '') =>
  sfc(
    `import preview from './preview';\nimport Button from './Button.vue';\n${before}\nconst { Story } = preview.meta(${input});`
  );

describe('the meta call', () => {
  it('is recognised by its shape, whatever the import path', () => {
    const { meta } = analyze(
      sfc(
        `import { sb as config } from '~/storybook';\nconst { Story: S } = config.type<{ args: { x: 1 } }>().meta({});`,
        '<S name="A" />'
      )
    );
    expect(meta).toMatchObject({
      previewLocal: 'config',
      previewSource: '~/storybook',
      previewImported: 'sb',
      storyLocal: 'S',
    });
  });

  it('is the one `Story` is destructured from', () => {
    // Another imported `.meta()` (a schema library, say) is not the meta call.
    const source = sfc(
      `import preview from './preview';\nimport { schema } from 'some-schema';\nconst described = schema.meta({ description: 'x' });\nconst { Story } = preview.meta({ title: 'T' });\nfunction later() { const { Story } = schema.meta({}); return Story; }`
    );
    expect(analyze(source).meta).toMatchObject({ previewLocal: 'preview', title: 'T' });
  });

  it('can be on a preview imported in the plain `<script>`', () => {
    const source = `<script lang="ts">\nimport preview from './preview';\n</script>\n${sfc('const { Story } = preview.meta({});')}`;
    expect(analyze(source).meta).toMatchObject({ previewLocal: 'preview' });
  });

  it('gives the place of its statement, receiver and pattern in the file', () => {
    const source = sfc(
      `import preview from './preview';\n// é ü 日本\nconst { Story, Template: T } = preview.meta({});`,
      '<Story name="A" />'
    );
    const { metaStatement } = analyze(source);
    const text = (range: { start: number; end: number }) => source.slice(range.start, range.end);
    expect(text(metaStatement)).toBe('const { Story, Template: T } = preview.meta({});');
    expect(text(metaStatement.receiver)).toBe('preview');
    expect(metaStatement.pattern.text).toBe('{ Story, Template: T }');
    expect(text(metaStatement.pattern)).toBe('{ Story, Template: T }');
  });

  it.each([
    ['no meta call', sfc(`import preview from './preview';`), /no `preview.meta\(\)` call/],
    [
      'a meta call on a local',
      sfc(`const preview = {};\nconst { Story } = preview.meta({});`),
      /no `preview.meta\(\)` call/,
    ],
    [
      'a meta call on a local that hides an import of the plain script',
      `<script lang="ts">\nimport preview from './preview';\n</script>\n${sfc('const preview = { meta: () => ({}) };\nconst { Story } = preview.meta({});')}`,
      /no `preview.meta\(\)` call/,
    ],
    [
      'a meta call on a type-only import',
      sfc(`import { type preview } from './preview';\nconst { Story } = preview.meta({});`),
      /no `preview.meta\(\)` call/,
    ],
    [
      'two meta calls taking Story',
      sfc(`${metaScript}\nconst { Story: B } = preview.meta({});`),
      /only one/,
    ],
    [
      'a second meta call that takes nothing',
      sfc(`${metaScript}\npreview.meta({});`),
      /only one `preview.meta\(\)` call/,
    ],
    [
      'a second meta call inside a function',
      sfc(`${metaScript}\nfunction other() { return preview.meta({}); }`),
      /only one `preview.meta\(\)` call/,
    ],
    [
      'no Story destructured',
      sfc(`import preview from './preview';\nconst meta = preview.meta({});`),
      /destructure `Story`/,
    ],
    [
      'a meta declared with let',
      sfc(`import preview from './preview';\nlet { Story } = preview.meta({});`),
      /with `const`/,
    ],
    [
      'another variable in the meta statement',
      sfc(`import preview from './preview';\nconst a = 1, { Story } = preview.meta({});`),
      /on its own/,
    ],
    [
      'something else taken from the meta call',
      sfc(`import preview from './preview';\nconst { Story, input } = preview.meta({});`),
      /only `Story` and `Template`/,
    ],
    [
      'a rest element taken from the meta call',
      sfc(`import preview from './preview';\nconst { Story, ...rest } = preview.meta({});`),
      /only `Story` and `Template`/,
    ],
    ['a second argument', withMeta('{}, Button'), /takes one argument/],
    [
      'no argument',
      sfc(`import preview from './preview';\nconst { Story } = preview.meta();`),
      /must be an object literal/,
    ],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(message);
  });
});

describe('the static fields of the meta', () => {
  it('reads `title`, `id`, `tags` and an imported `component`', () => {
    const { meta } = analyze(
      withMeta(`{ title: 'Atoms/Button', id: 'button', tags: ['a', \`b\`], component: Button }`)
    );
    expect(meta).toMatchObject({
      title: 'Atoms/Button',
      id: 'button',
      tags: ['a', 'b'],
      component: { local: 'Button', source: './Button.vue', imported: 'default' },
    });
  });

  it('reads a key written as a string, also in brackets', () => {
    expect(analyze(withMeta(`{ 'title': 'A', ['tags']: ['x'] }`)).meta).toMatchObject({
      title: 'A',
      tags: ['x'],
    });
  });

  it('accepts a `component` declared in the plain `<script>`, without its import', () => {
    const source = `<script lang="ts">\nconst Local = {};\n</script>\n${sfc(`${metaScript.replace('({})', '({ component: Local })')}`)}`;
    expect(analyze(source).meta.component).toBeUndefined();
  });

  it.each([
    [
      'a dynamic title',
      withMeta('{ title: t }', `declare const t: string;`),
      /`title` must be a string literal/,
    ],
    [
      'a title getter',
      withMeta(`{ get title() { return 'X'; } }`),
      /`title` must be a plain value/,
    ],
    ['a tags method', withMeta(`{ tags() { return []; } }`), /`tags` must be a plain value/],
    ['dynamic meta tags', withMeta('{ tags: [x] }'), /`tags` must be an array of string literals/],
    ['a dynamic id', withMeta('{ id: `a${1}` }'), /`id` must be a string literal/],
    [
      'a component that is not a name',
      withMeta('{ component: true ? Button : Button }'),
      /`component` must be the name of a component/,
    ],
    ['a spread in the meta', withMeta('{ ...shared }'), /cannot use a spread/],
    ['a computed key', withMeta(`{ ['ta' + 'gs']: ['!test'] }`), /cannot use a computed key/],
    [
      'excludeStories',
      withMeta(`{ excludeStories: ['Hidden'] }`),
      /`excludeStories` is not supported/,
    ],
    ['includeStories', withMeta(`{ includeStories: /x/ }`), /`includeStories` is not supported/],
    [
      'a render function',
      withMeta('{ render: () => null }'),
      /the meta `render` is not supported in a stories file: write what every story renders in a `<Template>`/,
    ],
    ['a render method', withMeta('{ render() { return null; } }'), /the meta `render`/],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(message);
  });
});

describe('the place of an error in the file', () => {
  const at = (message: string, line: number, column: number) =>
    expect.objectContaining({
      message: `[@storybook/addon-vue-csf] a.stories.vue:${line}:${column + 1}: ${message}`,
      loc: { file: 'a.stories.vue', line, column },
    });

  it('is the token a `<script setup>` cannot be parsed at', () => {
    const source = sfc(`import preview from './preview';\nconst a = ;`);
    expect(() => analyze(source)).toThrow(
      at('the `<script setup>` cannot be parsed: Unexpected token', 3, 10)
    );
  });

  it('counts the opening tag on the first line of a block', () => {
    const source = `<script setup lang="ts">const a = ;</script>\n<template><Story name="A" /></template>\n`;
    expect(() => analyze(source)).toThrow(
      at('the `<script setup>` cannot be parsed: Unexpected token', 1, 34)
    );
  });

  it('is the token a plain `<script>` cannot be parsed at', () => {
    const source = `<script>\nconst = 1;\n</script>\n${sfc(metaScript)}`;
    expect(() => analyze(source)).toThrow(
      at('the `<script>` cannot be parsed: Unexpected token', 2, 6)
    );
  });

  it('is the token a plain `<script>` written after `<script setup>` cannot be parsed at', () => {
    const source = `${sfc(metaScript)}<script lang="ts">\nconst x = 1;\nconst = 1;\n</script>\n`;
    expect(() => analyze(source)).toThrow(
      at('the `<script>` cannot be parsed: Unexpected token', 10, 6)
    );
  });

  it('is the export of a plain `<script>` written after `<script setup>`', () => {
    const source = `${sfc(metaScript)}<script lang="ts">\nexport const x = 1;\n</script>\n`;
    expect(() => analyze(source)).toThrow(
      expect.objectContaining({ loc: { file: 'a.stories.vue', line: 9, column: 0 } })
    );
  });

  it('is the node that breaks a rule', () => {
    expect(() => analyze(withMeta(`{ title: 1 }`))).toThrow(
      at('the meta `title` must be a string literal', 5, 40)
    );
    expect(() => analyze(withMeta(`{\n  title: 'A',\n  render: () => null,\n}`))).toThrow(
      at(
        'the meta `render` is not supported in a stories file: write what every story renders in a `<Template>`',
        7,
        2
      )
    );
  });

  it('is the top-level `await`', () => {
    expect(() => analyze(sfc(`${metaScript}\nawait Promise.resolve();`))).toThrow(
      expect.objectContaining({ loc: { file: 'a.stories.vue', line: 4, column: 0 } })
    );
  });

  it('is the declaration of a name that clashes with the generated code', () => {
    const source = `<script lang="ts">\nconst x = 1;\nconst Story = 1;\n</script>\n${sfc(metaScript)}`;
    expect(() => analyze(source)).toThrow(
      expect.objectContaining({ loc: { file: 'a.stories.vue', line: 3, column: 0 } })
    );
  });
});

describe('the script blocks', () => {
  it('allows a plain `<script>` without exports, and its `export default` options', () => {
    const source = `<script lang="ts">\nconst shared = { n: 1 };\nexport default { inheritAttrs: false };\nexport type Shared = typeof shared;\n</script>\n${sfc(metaScript)}`;
    expect(() => analyze(source)).not.toThrow();
  });

  it('allows await inside functions', () => {
    expect(() =>
      analyze(sfc(`${metaScript}\nconst load = async () => await fetch('x');`))
    ).not.toThrow();
  });

  it('reads a JavaScript script', () => {
    expect(analyze(sfc(metaScript, undefined, 'js')).meta.storyLocal).toBe('Story');
  });

  it.each([
    [
      'an export in the plain script',
      `<script lang="ts">\nexport const shared = { n: 1 };\n</script>\n${sfc(metaScript)}`,
      /plain `<script>` of a stories file cannot export/,
    ],
    [
      'a re-export in the plain script',
      `<script>\nexport * from './x';\n</script>\n${sfc(metaScript)}`,
      /cannot export/,
    ],
    ['top-level await', sfc(`${metaScript}\nconst data = await fetch('x');`), /top-level `await`/],
    [
      'top-level for await',
      sfc(`${metaScript}\nfor await (const x of []) {}`),
      /top-level `await`/,
    ],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(message);
  });
});

describe('what tools read from the scripts', () => {
  const source = `<script lang="ts">
import { shared } from './shared';
const local = 1;
</script>
${sfc(
  `import { ref as vueRef, type Ref } from 'vue';
import type { Props } from './types';
import * as icons from "./icons";
import preview from './preview';
import Button from './Button.vue';
/** A button. */
// not the description
const { Story } = preview.meta({ component: Button, 'title': 'T', args: { a: 1 }, [key]: 2 } satisfies object);
const count = vueRef(0);`.replace('[key]: 2', 'tags: []')
)}`;
  const analysis = analyze(source);
  const text = (range: { start: number; end: number }) => source.slice(range.start, range.end);

  it('gives the value imports of both script blocks, with their place', () => {
    expect(
      analysis.imports.map((item) => [text(item), text(item.source), item.specifiers])
    ).toEqual([
      [
        "import { shared } from './shared';",
        "'./shared'",
        [{ local: 'shared', imported: 'shared' }],
      ],
      [
        "import { ref as vueRef, type Ref } from 'vue';",
        "'vue'",
        [{ local: 'vueRef', imported: 'ref' }],
      ],
      ['import * as icons from "./icons";', '"./icons"', [{ local: 'icons', imported: '*' }]],
      [
        "import preview from './preview';",
        "'./preview'",
        [{ local: 'preview', imported: 'default' }],
      ],
      [
        "import Button from './Button.vue';",
        "'./Button.vue'",
        [{ local: 'Button', imported: 'default' }],
      ],
    ]);
    expect(analysis.imports[1]!.source.value).toBe('vue');
  });

  it('gives the names the scripts import or declare', () => {
    expect([...analysis.bindings].sort()).toEqual(
      ['Button', 'Story', 'count', 'icons', 'local', 'preview', 'shared', 'vueRef'].sort()
    );
  });

  it('gives the values of the meta object and its JSDoc, with TypeScript around the object', () => {
    const { properties, jsDoc } = analysis.metaStatement;
    expect(
      Object.fromEntries(Object.entries(properties).map(([key, range]) => [key, text(range)]))
    ).toEqual({
      component: 'Button',
      title: "'T'",
      args: '{ a: 1 }',
      tags: '[]',
    });
    expect(jsDoc).toBe('/** A button. */');
  });
});

describe('the language of the scripts', () => {
  it.each([
    ['tsx in `<script setup>`', sfc(metaScript, undefined, 'tsx'), 'tsx'],
    ['jsx in `<script setup>`', sfc(metaScript, undefined, 'jsx'), 'jsx'],
    [
      'tsx in the plain `<script>`',
      `<script lang="tsx">\nconst a = 1;\n</script>\n${sfc(metaScript)}`,
      'tsx',
    ],
  ])('rejects %s', (_, source, lang) => {
    expect(() => analyze(source)).toThrow(
      new RegExp(`\`lang="${lang}"\` is not supported in a stories file`)
    );
  });
});

describe('names the generated code needs', () => {
  it.each([
    [
      'a variable',
      sfc(
        `import preview from './preview';\nconst __vueCsf_meta = 1;\nconst { Story } = preview.meta({});`
      ),
      '__vueCsf_meta',
    ],
    [
      'an import',
      sfc(
        `import preview from './preview';\nimport __vueCsfThing from './x';\nconst { Story } = preview.meta({});`
      ),
      '__vueCsfThing',
    ],
    [
      'a name of the plain `<script>`',
      `<script lang="ts">\nconst __vueCsf_preview = 1;\n</script>\n${sfc(metaScript)}`,
      '__vueCsf_preview',
    ],
  ])('rejects %s that starts with the reserved prefix', (_, source, name) => {
    expect(() => analyze(source)).toThrow(
      new RegExp(`\`${name}\` cannot be used: names starting with \`__vueCsf\` are reserved`)
    );
  });

  it.each([
    ['declares', `const Story = 'shared';`],
    ['imports', `import { Story } from './other';`],
  ])('rejects a plain `<script>` that %s the name taken from the meta call', (_, plain) => {
    const source = `<script lang="ts">\n${plain}\n</script>\n${sfc(metaScript)}`;
    expect(() => analyze(source)).toThrow(
      /`Story` is taken from the meta call and is also a name of the plain `<script>`.*const \{ Story: StoryComponent \} = preview\.meta/
    );
  });

  it('allows the plain `<script>` to declare the name when the meta call renames it', () => {
    const source = `<script lang="ts">\nconst Story = 'shared';\n</script>\n${sfc(`import preview from './preview';\nconst { Story: S } = preview.meta({});`, '<S name="A" />')}`;
    expect(() => analyze(source)).not.toThrow();
  });
});
