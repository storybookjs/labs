import { describe, expect, it } from 'vite-plus/test';

import { VueCsfError } from '../errors.ts';
import { analyze, sfc } from './__test__/helpers.ts';

const withMeta = (input: string, declaration = '', lang = 'ts') =>
  sfc(
    `import preview from './preview';\nimport Button from './Button.vue';\n${declaration}\nconst { Story } = preview.meta(${input});`,
    undefined,
    lang
  );

describe('the meta call as a macro', () => {
  it('can reference imports, globals, the plain `<script>` and its own locals', () => {
    const source = `<script lang="ts">
import { fromPlain } from './plain';
const shared = { label: 'Shared' };
function helper() { return 1; }
</script>
<script setup lang="ts">
import { ref } from 'vue';
import preview from './preview';
import Button from './Button.vue';
const count = ref(0);
const { Story } = preview.meta({
  component: Button,
  args: { label: shared.label, value: helper(), plain: fromPlain, when: Date.now(), count: undefined },
  loaders: [async (context) => { const local = await fetch(String(context)); return { local }; }],
  play: function play({ canvas }) { const count = 1; return canvas ?? count; },
  decorators: [(story) => { class Local {} return new Local() && story(); }],
  parameters: { count: 1, nested: { label: 'x' } },
});
</script>
<template><Story name="A" :args="{ count }" /></template>`;
    expect(() => analyze(source)).not.toThrow();
  });

  it('does not count TypeScript type positions as references', () => {
    const source = withMeta(
      `{ args: { label: 'x' } satisfies Args as Partial<Props & { n: typeof count; k: Kind }> }`,
      `interface Props { a: number }\ntype Args = { label: string };\nconst count = 1;\nenum Kind { A }`
    );
    expect(() => analyze(source)).not.toThrow();
  });

  it.each([
    [
      'the own name of a function expression',
      'const f = 1;',
      '{ play: function f(n: number): number { return n && f(n - 1); } }',
    ],
    [
      'the own name of a class expression',
      'const C = 1;',
      '{ args: { make: class C { static of() { return new C(); } } } }',
    ],
    ['a parameter', 'const count = 1;', '{ decorators: [(count: number) => count] }'],
    ['a local enum', 'const E = 1;', '{ play() { enum E { A = 1 } return E.A; } }'],
    [
      'a `var` of an inner function',
      'const a = 1;',
      '{ play() { if (Math.random()) { var a = 2; } return a; } }',
    ],
    ['a catch parameter', 'const e = 1;', '{ play() { try {} catch (e) { return e; } } }'],
    [
      'a property name',
      'const count = 1;',
      '{ args: { count: 1 }, parameters: { n: Button.count } }',
    ],
  ])('allows %s that is named like a `<script setup>` variable', (_, declaration, input) => {
    expect(() => analyze(withMeta(input, declaration))).not.toThrow();
  });

  it.each([
    ['a variable', 'const label = "x";', '{ args: { label } }', 'label'],
    [
      'a ref',
      "import { ref } from 'vue';\nconst count = ref(0);",
      '{ args: { n: count.value } }',
      'count',
    ],
    ['a function', 'function make() { return {}; }', '{ args: make() }', 'make'],
    ['a class', 'class Thing {}', '{ args: { thing: new Thing() } }', 'Thing'],
    ['a destructured name', 'const { a } = { a: 1 };', '{ args: { a } }', 'a'],
    ['an array pattern name', 'const [first] = [1];', '{ args: { first } }', 'first'],
    ['an enum', 'enum Kind { A }', '{ args: { kind: Kind.A } }', 'Kind'],
    [
      'a macro result',
      'const props = defineProps<{ a: string }>();',
      '{ args: { a: props.a } }',
      'props',
    ],
    [
      'a variable inside a function',
      'const count = 1;',
      '{ play: () => { console.log(count); } }',
      'count',
    ],
    ['a variable in a computed key', 'const key = "a";', '{ args: { [key]: 1 } }', 'key'],
    ['a `var` declared in a block', 'if (true) { var local = 1; }', '{ args: { local } }', 'local'],
    [
      'a variable in an enum initializer',
      'const x = 2;',
      '{ play() { enum E { A = x } return E.A; } }',
      'x',
    ],
    ['the Story it declares', '', '{ args: { s: Story } }', 'Story'],
  ])('rejects a meta that references %s of `<script setup>`', (_, declaration, input, name) => {
    const run = () => analyze(withMeta(input, declaration));
    expect(run).toThrow(VueCsfError);
    expect(run).toThrow(
      new RegExp(
        `cannot reference \`${name}\`, which is declared in \`<script setup>\`.*Move \`${name}\` to a plain \`<script>\` block, or import it`
      )
    );
  });

  it('rejects a reference to a variable declared after the call', () => {
    const source = sfc(
      `import preview from './preview';\nconst { Story } = preview.meta({ args: { later } });\nconst later = 1;`
    );
    expect(() => analyze(source)).toThrow(/cannot reference `later`/);
  });

  it('points at the reference', () => {
    const source = withMeta('{\n  args: { label },\n}', `const label = 'x';`);
    expect(() => analyze(source)).toThrow(
      expect.objectContaining({ loc: { file: 'a.stories.vue', line: 6, column: 10 } })
    );
  });

  it('finds the argument and points at the reference in a file with CRLF line endings', () => {
    const lines = Array.from({ length: 20 }, (_, index) => `const local${index} = ${index};`);
    const source = withMeta('{\n  args: { label },\n}', `${lines.join('\n')}\nconst label = 'x';`);
    expect(() => analyze(source.replaceAll('\n', '\r\n'))).toThrow(
      expect.objectContaining({ loc: { file: 'a.stories.vue', line: 26, column: 10 } })
    );
  });

  it('checks a JavaScript file too', () => {
    const source = withMeta('{ args: { label } }', `let label = 'x';`, 'js');
    expect(() => analyze(source)).toThrow(/cannot reference `label`/);
  });

  it('finds the argument after characters of more than one byte', () => {
    const source = withMeta('{ args: { label } }', `// é ü 日本 😀\nconst label = 'x';`);
    expect(() => analyze(source)).toThrow(/cannot reference `label`/);
    expect(() =>
      analyze(withMeta('{ args: { n: 1 } }', `// é ü 日本 😀\nconst label = 'x';`))
    ).not.toThrow();
  });
});
