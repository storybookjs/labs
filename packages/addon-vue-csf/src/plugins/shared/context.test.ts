import { describe, expect, it } from 'vite-plus/test';

import { createPluginContext, parseModuleId } from './context.ts';

describe('parseModuleId', () => {
  it('splits a module id into its file and its query', () => {
    expect(parseModuleId('/p/A.stories.vue')).toEqual({ file: '/p/A.stories.vue' });
    expect(parseModuleId('/p/A.stories.vue?vue&type=script')).toEqual({
      file: '/p/A.stories.vue',
      query: 'vue&type=script',
    });
    expect(parseModuleId('C:/p/A.stories.vue?raw')).toEqual({
      file: 'C:/p/A.stories.vue',
      query: 'raw',
    });
  });

  it('keeps a `#` in the path', () => {
    expect(parseModuleId('/code/C#/A.stories.vue?raw')).toEqual({
      file: '/code/C#/A.stories.vue',
      query: 'raw',
    });
  });
});

describe('isStoriesFile', () => {
  it('is true for a stories file itself only', () => {
    const { isStoriesFile } = createPluginContext();
    expect(isStoriesFile('/p/A.stories.vue')).toBe(true);
    expect(isStoriesFile('/code/C#/A.stories.vue')).toBe(true);
    expect(isStoriesFile('/p/A.stories.vue?vue&type=script')).toBe(false);
    expect(isStoriesFile('/p/A.stories.vue?')).toBe(false);
    expect(isStoriesFile('/p/A.vue')).toBe(false);
  });

  it('follows the `include` option', () => {
    const { isStoriesFile } = createPluginContext({ include: /\.story\.vue$/ });
    expect(isStoriesFile('/p/A.story.vue')).toBe(true);
    expect(isStoriesFile('/p/A.stories.vue')).toBe(false);
  });

  it('gives the same answer every time with a global `include`', () => {
    const { isStoriesFile } = createPluginContext({ include: /\.stories\.vue$/g });
    expect([1, 2, 3].map(() => isStoriesFile('/p/A.stories.vue'))).toEqual([true, true, true]);
  });
});
