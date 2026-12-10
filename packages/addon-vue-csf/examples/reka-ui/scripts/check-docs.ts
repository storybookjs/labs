// Checks the docgen and story docs the static build wrote for the `.stories.vue` files
// (`storybook build` first). Run by `pnpm test:ci`.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';

import { join, normalize, resolve } from 'pathe';

const output = join(import.meta.dirname, '../storybook-static');
const read = (path: string) => JSON.parse(readFileSync(join(output, path), 'utf8'));
const docgen = (id: string) => read(`services/core/docgen/${id}.json`).components[id];
const storyDocs = (id: string) => read(`services/core/story-docs/${id}.json`).components[id];

// Every component of a `.stories.vue` file is in the components manifest, with docgen and stories.
const manifest = read('manifests/components.json').components;
for (const id of [
  'slider',
  'tabs',
  'checkbox',
  'progress',
  'slot-args-vue-csf',
  'path-alias-vue-csf',
]) {
  assert.ok(manifest[id]?.docgen && manifest[id]?.stories, `${id} in the components manifest`);
}

// Docgen of a component documented from a `.stories.vue` file: the stories file's path, the JSDoc
// of the meta call, the component's props.
const slider = docgen('slider');
assert.equal(slider.path, './src/components/Slider.stories.vue');
assert.match(slider.description, /^An input where the user selects a value/);
assert.ok(slider.argTypes.modelValue && slider.argTypes.step, 'Slider props');

// The same component from a `.stories.vue` and a `.stories.ts` file: the same docgen, the same
// snippet for the same story.
const {
  id: _vueId,
  path: _vuePath,
  description: _vueDescription,
  ...cardFromVue
} = docgen('slot-args-vue-csf');
const {
  id: _tsId,
  path: _tsPath,
  description: _tsDescription,
  ...cardFromTs
} = docgen('slot-args-csf');
assert.deepEqual(cardFromVue, cardFromTs);
assert.equal(
  storyDocs('slot-args-vue-csf').stories['slot-args-vue-csf--slot-args'].snippet,
  storyDocs('slot-args-csf').stories['slot-args-csf--slot-args'].snippet
);

// A component imported through a tsconfig path alias (`@/components/Card.vue`): the same docgen
// and snippet as from `.stories.ts`, the import as written. The story named `Card`, like the
// component's import, gets its snippet too.
const {
  id: _aliasVueId,
  path: _aliasVuePath,
  description: _aliasVueDescription,
  ...aliasFromVue
} = docgen('path-alias-vue-csf');
const {
  id: _aliasTsId,
  path: _aliasTsPath,
  description: _aliasTsDescription,
  ...aliasFromTs
} = docgen('path-alias-csf');
assert.deepEqual(aliasFromVue, aliasFromTs);
assert.equal(aliasFromVue.name, 'Card');
assert.ok(aliasFromVue.argTypes?.heading, 'Card props through the alias');
const aliasStories = storyDocs('path-alias-vue-csf').stories;
assert.equal(
  aliasStories['path-alias-vue-csf--heading'].snippet,
  storyDocs('path-alias-csf').stories['path-alias-csf--heading'].snippet
);
assert.match(
  aliasStories['path-alias-vue-csf--heading'].snippet,
  /^import Card from '@\/components\/Card\.vue';$/m
);
assert.match(
  aliasStories['path-alias-vue-csf--card-story'].snippet,
  /<Card heading="A story named Card" \/>/
);

// Descriptions from HTML comments, the addon's own `as-child` snippet, warnings for script locals.
const sliderStories = storyDocs('slider').stories;
assert.equal(
  sliderStories['slider--default'].description,
  'One thumb, at the middle of the range.'
);
assert.match(sliderStories['slider--default'].snippet, /<Slider v-model="modelValue" \/>/);
// The template the live snippet is filled from, with the import of the stories file.
assert.match(sliderStories['slider--default'].template[0], /import Slider from '\.\/Slider\.vue';/);
assert.match(storyDocs('progress').stories['progress--about'].snippet, /^<template>\n {2}<p /);
assert.match(storyDocs('checkbox').stories['checkbox--indeterminate'].warning, /`checkboxOne`/);

// Nothing refers to the CSF files the addon writes for the renderer, or to its renamed imports;
// no snippet, import or message the addon restores (`.stories.vue` payloads) has an absolute path
// of this machine.
const machinePaths = [
  ...new Set(
    [resolve(import.meta.dirname, '../../../../..'), homedir(), tmpdir(), realpathSync(tmpdir())]
      .map((path) => normalize(path))
      .filter((path) => path !== '/')
  ),
];
const absolutePath =
  /(?:^|[\s'"`(=:])(?:\/(?:home|Users|root|tmp|private|var|opt|mnt|srv|workspace)\/|[A-Za-z]:[\\/])/;
const checkStrings = (value: unknown, where: string, key = ''): void => {
  if (typeof value === 'string') {
    if (['snippet', 'template', 'import', 'message', 'warning'].includes(key)) {
      const text = value.replaceAll('\\', '/');
      for (const path of machinePaths)
        assert.ok(!text.includes(path), `${where}: ${key} has ${path}`);
      assert.doesNotMatch(value, absolutePath, `${where}: ${key} has an absolute path`);
      if (key === 'message') {
        // Restored errors drop the code frames and the CSF text that point into the CSF file.
        assert.doesNotMatch(value, /^\s*>?\s*\d*\s*\|/m, `${where}: a code frame`);
        assert.doesNotMatch(value, /export default \{/, `${where}: the CSF text`);
      }
    }
  } else if (value && typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value)) {
      // The code of a snippet template is an array of strings.
      checkStrings(child, `${where}.${childKey}`, Array.isArray(value) ? key : childKey);
    }
  }
};
for (const folder of ['services/core/docgen', 'services/core/story-docs']) {
  for (const file of readdirSync(join(output, folder))) {
    const text = readFileSync(join(output, folder, file), 'utf8');
    assert.doesNotMatch(
      text,
      /addon-vue-csf\/(?:src|project|external)\/|\.stories\.vue\.stories\.ts|VueCsf__/,
      file
    );
    const { components } = JSON.parse(text) as { components: Record<string, { path: string }> };
    for (const [id, payload] of Object.entries(components)) {
      if (payload.path.endsWith('.stories.vue')) checkStrings(payload, `${file}: ${id}`);
    }
  }
}
console.log('Docgen and story docs of the .stories.vue files: ok');
