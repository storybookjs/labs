import { StorybookError as PreviewStorybookError } from 'storybook/internal/preview-errors';
import { StorybookError as ServerStorybookError } from 'storybook/internal/server-errors';
import { describe, expect, it } from 'vite-plus/test';

import {
  VueCsfError,
  VueCsfPackageExportError,
  VueCsfPluginOrderError,
} from '../compiler-shared/errors.ts';
import {
  VueCsfExtractionError,
  VueCsfMetaNotFoundError,
  VueCsfMountError,
} from '../runtime/errors.ts';
import { ERROR_CODES } from './errors.ts';

const serverErrors = [
  new VueCsfError('a.stories.vue', 'broken', { loc: { line: 3, column: 4 } }),
  new VueCsfPluginOrderError('missing'),
  new VueCsfPackageExportError('./internal/runtime'),
];
const previewErrors = [
  new VueCsfExtractionError('a.stories.vue', new Error('boom')),
  new VueCsfMetaNotFoundError('a.stories.vue'),
  new VueCsfMountError(),
];

describe('errors of the addon', () => {
  it('are Storybook errors with a code, named after their class', () => {
    expect(
      [...serverErrors, ...previewErrors].map((error) => ({
        name: error.name,
        fromStorybook: error.fromStorybook,
        message: error.message,
      }))
    ).toMatchInlineSnapshot(`
      [
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] a.stories.vue:3:5: broken",
          "name": "SB_ADDON_VUE-CSF_0001 (VueCsfError)",
        },
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] missing",
          "name": "SB_ADDON_VUE-CSF_0002 (VueCsfPluginOrderError)",
        },
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] the package has no "./internal/runtime" export",
          "name": "SB_ADDON_VUE-CSF_0003 (VueCsfPackageExportError)",
        },
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] a.stories.vue failed while its stories were read. The <script setup> block and the props of each <Story> run once outside of any story to read the stories; they cannot depend on a story or its decorators. Cause: boom",
          "name": "SB_ADDON_VUE-CSF_0004 (VueCsfExtractionError)",
        },
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] the meta of a.stories.vue was not created: the addon's Vite plugin did not move its \`preview.meta()\` call to the module.",
          "name": "SB_ADDON_VUE-CSF_0005 (VueCsfMetaNotFoundError)",
        },
        {
          "fromStorybook": true,
          "message": "[@storybook/addon-vue-csf] the play function of a <Story> cannot call \`mount\`: the story is already mounted when it runs. Use \`beforeEach\` for what must run before the story is mounted.",
          "name": "SB_ADDON_VUE-CSF_0006 (VueCsfMountError)",
        },
      ]
    `);
  });

  it('extend the Storybook error of the bundle they are thrown in', () => {
    for (const error of serverErrors) expect(error).toBeInstanceOf(ServerStorybookError);
    for (const error of previewErrors) expect(error).toBeInstanceOf(PreviewStorybookError);
  });

  it('have one code each', () => {
    expect(new Set(Object.values(ERROR_CODES)).size).toBe(Object.keys(ERROR_CODES).length);
  });

  it('keep their code when a bundler sets its own on an error thrown in a plugin', () => {
    const error = new VueCsfError('a.stories.vue', 'broken');
    (error as { code: unknown }).code = 'PLUGIN_ERROR';
    expect(error.name).toBe('SB_ADDON_VUE-CSF_0001 (VueCsfError)');
  });

  it('keep the location Vite reads', () => {
    const error = new VueCsfError('a.stories.vue', 'broken', { loc: { line: 3, column: 4 } });
    expect(error.loc).toEqual({ file: 'a.stories.vue', line: 3, column: 4 });
  });
});
