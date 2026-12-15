import { compileScript, parse } from 'vue/compiler-sfc';
import { describe, expect, it } from 'vite-plus/test';

import { filename, key, moved, proxy, runtime, simple, source } from '../../__test__/compile.ts';

describe('moveVueCsfMeta', () => {
  it('moves the meta statement into a new plain `<script>` with the same `lang`', () => {
    const { code } = moved(source);
    const [script, rest] = code.split('</script>\n<script setup lang="ts">');
    expect(script).toBe(
      `<script lang="ts">
import __vueCsf_preview from "${proxy}";
import { storyComponents as __vueCsf_storyComponents } from "${runtime}";
const __vueCsf_meta = __vueCsf_preview.meta({
  title: 'Atoms/Button',
  component: Button,
  args: { label: 'Button' },
  tags: ['autodocs'],
});
const { Story, Template: T } = __vueCsf_storyComponents(__vueCsf_meta, ${key});
`
    );
    // `<script setup>` keeps everything else.
    expect(rest).not.toContain('preview.meta');
    expect(rest).toContain("import preview from '#.storybook/preview';");
    expect(rest).toContain('const count = ref(0);');
    // The template is untouched.
    expect(code.slice(code.indexOf('<template>'))).toBe(source.slice(source.indexOf('<template>')));
  });

  it('appends the meta statement to an existing plain `<script>`, after its code', () => {
    const sfc = `<script lang="ts">\nconst shared = { n: 1 };\nexport default { inheritAttrs: false };\n</script>\n${simple('const { Story } = preview.meta({ component: Button, args: { n: shared.n } });')}`;
    const { code } = moved(sfc);
    expect(code.split('<script setup')[0]).toBe(
      `<script lang="ts">
import __vueCsf_preview from "${proxy}";
import { storyComponents as __vueCsf_storyComponents } from "${runtime}";

const shared = { n: 1 };
export default { inheritAttrs: false };

const __vueCsf_meta = __vueCsf_preview.meta({ component: Button, args: { n: shared.n } });
const { Story } = __vueCsf_storyComponents(__vueCsf_meta, ${key});
</script>
`
    );
  });

  it('keeps a `.type<…>()` chain, a TypeScript wrapper and the JavaScript `lang`', () => {
    const ts = moved(
      simple('const { Story } = preview.type<{ args: { a: 1 } }>().meta({}) satisfies object;')
    ).code;
    expect(ts).toContain(
      'const __vueCsf_meta = __vueCsf_preview.type<{ args: { a: 1 } }>().meta({}) satisfies object;'
    );
    const js = moved(simple('const { Story } = preview.meta({});', undefined, '')).code;
    expect(js.startsWith('<script>\n')).toBe(true);
  });

  it('adds the plain `<script>` at the start of the file, whatever the `<script setup>` tag holds', () => {
    const sfc = `<template><Story name="A" /></template>\n<script data-x="<script" setup lang="ts">\nimport preview from '#.storybook/preview';\nconst { Story } = preview.meta({});\n</script>\n`;
    const { code } = moved(sfc);
    expect(code.startsWith('<script lang="ts">\nimport __vueCsf_preview')).toBe(true);
    expect(code).toContain(
      '</script>\n<template><Story name="A" /></template>\n<script data-x="<script" setup lang="ts">'
    );
    expect(() => compileScript(parse(code, { filename }).descriptor, { id: 'abc' })).not.toThrow();
  });

  it('maps the moved code back to the stories file', () => {
    const { code, map } = moved(source);
    expect(map.sources).toEqual([filename]);
    expect(map.sourcesContent).toEqual([source]);
    // The source line of the first segment of each output line (0-based).
    const sourceLines: (number | undefined)[] = [];
    let sourceLine = 0;
    for (const line of map.mappings.split(';')) {
      const segments = line ? line.split(',').map(decodeVlq) : [];
      sourceLines.push(segments.length ? sourceLine + segments[0]![2]! : undefined);
      for (const segment of segments) sourceLine += segment[2] ?? 0;
    }
    const outputLine = code.split('\n').findIndex((line) => line.startsWith('const __vueCsf_meta'));
    const sourceMetaLine = source.split('\n').findIndex((line) => line.includes('preview.meta('));
    expect(sourceLines[outputLine]).toBe(sourceMetaLine);
    // `args: { label: 'Button' },`, two lines below.
    expect(sourceLines[outputLine + 3]).toBe(sourceMetaLine + 3);
  });
});

/** Decodes one segment of source map mappings. */
function decodeVlq(segment: string): number[] {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const values: number[] = [];
  let value = 0;
  let shift = 0;
  for (const char of segment) {
    const digit = chars.indexOf(char);
    value += (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
    } else {
      values.push(value & 1 ? -(value >> 1) : value >> 1);
      value = 0;
      shift = 0;
    }
  }
  return values;
}
