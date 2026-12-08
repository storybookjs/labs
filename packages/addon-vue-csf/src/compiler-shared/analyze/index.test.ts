import { describe, expect, it } from 'vite-plus/test';

import { VueCsfError } from '../errors.ts';
import { analyze, metaScript, sfc } from './__test__/helpers.ts';

describe('analyzeVueCsf', () => {
  it('reads a JavaScript stories file', () => {
    expect(analyze(sfc(metaScript, undefined, 'js')).meta).toMatchObject({ storyLocal: 'Story' });
  });

  it.each([
    ['a file that is not a valid SFC', '<script setup>\nconst a = 1;\n', /not a valid Vue SFC/],
    ['no `<script setup>`', '<template><Story name="A" /></template>', /needs a `<script setup>`/],
  ])('rejects %s', (_, source, message) => {
    expect(() => analyze(source)).toThrow(VueCsfError);
    expect(() => analyze(source)).toThrow(message);
  });

  it('names the file in the error', () => {
    expect(() => analyze('<template />')).toThrow(
      /^\[@storybook\/addon-vue-csf\] a\.stories\.vue: /
    );
  });
});
