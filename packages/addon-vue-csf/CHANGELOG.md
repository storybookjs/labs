# @storybook/addon-vue-csf

## 0.2.0

### Minor Changes

- [#94](https://github.com/storybookjs/labs/pull/94) [`f08ce60`](https://github.com/storybookjs/labs/commit/f08ce6099343d0992893bd7cfcd4cf40f30e0214) Thanks [@huang-julien](https://github.com/huang-julien)! - The `setup()` functions of the preview know which stories file is read. They already ran once per `.stories.vue` file, outside of any story, to read its stories. They now get a third argument then, typed `StoriesReadInfo`: the import path of the file as `fileName`, and as `parameters` those of the preview merged with those of `preview.meta()`. A framework or a preview can use it to install what the script of the file needs, such as a router on the right route. The second argument, the story context, is still `undefined` during the read.

### Patch Changes

- [#95](https://github.com/storybookjs/labs/pull/95) [`b36b6d9`](https://github.com/storybookjs/labs/commit/b36b6d9467dd9442b14716b58977b1bd3792ddf2) Thanks [@huang-julien](https://github.com/huang-julien)! - Fix the docgen server with Storybook 11.1, which calls docgen and story-docs providers with a list of inputs: `storybook build` failed with `Cannot read properties of undefined (reading 'type')`. Storybook 11.0 keeps working.

## 0.1.0

### Minor Changes

- [#71](https://github.com/storybookjs/labs/pull/71) [`f2f59bb`](https://github.com/storybookjs/labs/commit/f2f59bba9bfa4ba52c664dd2089e4e062c73ff9c) Thanks [@huang-julien](https://github.com/huang-julien)! - Document `.stories.vue` files in autodocs: the props of the component, a description of each story from the HTML comment above its `<Story>`, and code snippets that follow Controls. The `snippet` option of the addon, a function that takes a snippet and returns another, changes them, e.g. to drop the import of an auto-imported component.

- [#58](https://github.com/storybookjs/labs/pull/58) [`259d21a`](https://github.com/storybookjs/labs/commit/259d21a64c969c0391144ee7c41772247c1fab9b) Thanks [@huang-julien](https://github.com/huang-julien)! - Stories written in `.stories.vue` files show up in the sidebar, with the `title`, `id` and `tags` of their meta. Storybook reads them without running the file, so these values, and the `name`, `export-name`, `extend`, `tags` and `as-child` of a `<Story>`, have to be static.

- [#65](https://github.com/storybookjs/labs/pull/65) [`3df3773`](https://github.com/storybookjs/labs/commit/3df3773a9b61b1317a1b89bc1ac8c0077f0e835d) Thanks [@huang-julien](https://github.com/huang-julien)! - Args can use the state of the stories file. With `:args="{ count, onClick: () => count++ }"`, a change of `count` re-renders the story and updates Controls, and an edit in Controls still applies: the last change wins.

- [#59](https://github.com/storybookjs/labs/pull/59) [`121163e`](https://github.com/storybookjs/labs/commit/121163e1bd6b163794bffe11202ec4b70ebd2b40) Thanks [@huang-julien](https://github.com/huang-julien)! - The `preview.meta()` call of `<script setup>` runs once for the file, not each time a story renders. Its argument can use imports and the constants of a plain `<script>` (except for `title`, `id` and `tags`, which are written as literals), but not the variables of `<script setup>`: an error names the variable to move.

- [#56](https://github.com/storybookjs/labs/pull/56) [`0cc33aa`](https://github.com/storybookjs/labs/commit/0cc33aa8679c0dc8097652ef36be6e6948396e96) Thanks [@huang-julien](https://github.com/huang-julien)! - The script of a stories file is checked when Storybook reads it. It needs a `<script setup>`, in JavaScript or TypeScript, with one `const { Story } = preview.meta({ … })` call. A meta that Storybook cannot read without running the file, such as one with a spread or a computed `title`, is an error that says what to write instead.

- [#57](https://github.com/storybookjs/labs/pull/57) [`de46047`](https://github.com/storybookjs/labs/commit/de46047461648f44408a701454dd781a1ab3ec8a) Thanks [@huang-julien](https://github.com/huang-julien)! - The template of a stories file holds `<Story>` components, and at most one `<Template>`. A `<Story>` takes a `name`, an `export-name` or both, and `extend="Primary"` starts from the args, annotations and content of another story of the file. Other content at the root of the template, `v-if` and `v-for` on a `<Story>`, and two stories with the same name are errors.

- [#70](https://github.com/storybookjs/labs/pull/70) [`565dac2`](https://github.com/storybookjs/labs/commit/565dac272c1f9abd450e40485585c26d146a3f7c) Thanks [@huang-julien](https://github.com/huang-julien)! - Add the `runtimeCompiler` option of the addon. In `.storybook/main.ts`, `addons: [{ name: '@storybook/addon-vue-csf', options: { runtimeCompiler: false } }]` uses the build of Vue without its template compiler. The string `template` of components returned by `render` functions and `decorators` is then compiled at build time. With it, the option `templateCompilation: { include: [...] }` does the same for every returned component of the files and packages it lists, and `templateCompilation: false` turns it off.

- [#63](https://github.com/storybookjs/labs/pull/63) [`76117f6`](https://github.com/storybookjs/labs/commit/76117f69abaec487ea317e6de2258e9f934ba42d) Thanks [@huang-julien](https://github.com/huang-julien)! - Choose what a story renders:

  - `<Story name="Primary" />` renders the meta's `component` with the args of the story;
  - slots written in a `<Story>` are passed to the component;
  - `<template #template="{ args, context }">` replaces what the story renders;
  - `as-child` renders the content of the `<Story>` as is, without the component;
  - a `<Template v-slot="{ args, context }">` at the root of the file renders every story without content of its own. Take it from the meta call: `const { Story, Template } = preview.meta({ … })`.

  The meta cannot have a `render`: use `<Template>`. Stories can use the state and functions of `<script setup>`, and `inject()` what the `setup()` of the preview provides. A `:play` function cannot call `mount`: use `beforeEach` for what must run before the story is mounted.

- [#60](https://github.com/storybookjs/labs/pull/60) [`3c53014`](https://github.com/storybookjs/labs/commit/3c5301456e20e7bbd9797534344b63116468ae98) Thanks [@huang-julien](https://github.com/huang-julien)! - First release: write Storybook stories for Vue as single-file components. A `.stories.vue` file calls `preview.meta()` in `<script setup>` and writes each story as a `<Story>` in its template:

  ```vue
  <script setup lang="ts">
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  const { Story } = preview.meta({ component: Button });
  </script>

  <template>
    <Story name="Primary" :args="{ label: 'Button' }" />
  </template>
  ```

  To set it up:

  - add `@storybook/addon-vue-csf` to the `addons` of `.storybook/main.ts`, and `../src/**/*.stories.vue` to its `stories`;
  - create the preview with `definePreview`, and import it with a relative path, or as `#.storybook/preview` with `"#.storybook/preview": "./.storybook/preview.ts"` in the `imports` of `package.json`.

  Needs Storybook 11 with `@storybook/vue3-vite`, Vue 3.5, Vite 6.3 or later, `@vitejs/plugin-vue` 5.2 or later and Node.js 22.19 or later.

- [#53](https://github.com/storybookjs/labs/pull/53) [`5bd7aba`](https://github.com/storybookjs/labs/commit/5bd7abae07ff53e1b9356ceef269dc9e00a04149) Thanks [@huang-julien](https://github.com/huang-julien)! - `preview.meta()` returns typed `Story` and `Template` components in a `.stories.vue` file. `<Story>` checks `:args` against the props of the meta's `component`, and asks for the required args the meta does not set, unless the story has `extend` or `as-child`. Slots are typed too: those of the component, and `args` and `context` in `#template`. To get the types, import `vueCsf` from `@storybook/addon-vue-csf` in `.storybook/preview.ts` and add it to `definePreview`: `addons: [vueCsf()]`.

### Patch Changes

- [#81](https://github.com/storybookjs/labs/pull/81) [`1194ec1`](https://github.com/storybookjs/labs/commit/1194ec1afbe57c02c34b01f6f3e1135903231c53) Thanks [@huang-julien](https://github.com/huang-julien)! - Log the calls of spies written in `:args`, e.g. `:args="{ onClick: fn() }"`, in the Actions panel, and count them in `play` functions across re-renders. Args that change during a `play` function are sent to Controls once it ends, so the story does not restart its spies midway. Date args can be edited in Controls.

- [#87](https://github.com/storybookjs/labs/pull/87) [`674345c`](https://github.com/storybookjs/labs/commit/674345cfc319da64ca142ec72c4cd824d8c82172) Thanks [@huang-julien](https://github.com/huang-julien)! - Docs read the args written with a TypeScript non-null assertion, e.g. `:args="{ label: 'Button' }!"`.

- [#85](https://github.com/storybookjs/labs/pull/85) [`7d58f6d`](https://github.com/storybookjs/labs/commit/7d58f6d8f7ce38b5ad20f796515c84fdf208905b) Thanks [@huang-julien](https://github.com/huang-julien)! - Snippets show the values of args that read `const` declarations of the plain `<script>`. A snippet changed by the `snippet` option still follows Controls when the change allows it, and a warning is logged when it does not or when the hook throws. Docs errors show paths relative to the project.

- [#84](https://github.com/storybookjs/labs/pull/84) [`1f7892f`](https://github.com/storybookjs/labs/commit/1f7892f521dc96c55bf8be2f503cdbe1d5e6fa0d) Thanks [@huang-julien](https://github.com/huang-julien)! - Most errors in a stories file give its line and column, and Vite's error overlay shows the code. Errors that compare stories, such as duplicate names or an unknown `extend`, only name the file. All are Storybook errors, with an `SB_ADDON_VUE-CSF` code.

- [#82](https://github.com/storybookjs/labs/pull/82) [`c044d62`](https://github.com/storybookjs/labs/commit/c044d624d107e06f27969e26c67a5cfb25a5d1a2) Thanks [@huang-julien](https://github.com/huang-julien)! - Allow story names that are also JavaScript globals, such as `Object`, `Map` or `Error`. When a name gives an export name that is not valid or already taken, the error suggests an `export-name`.

- [#86](https://github.com/storybookjs/labs/pull/86) [`0a7dafa`](https://github.com/storybookjs/labs/commit/0a7dafa4121f90b1ed077a249c360645d61c085a) Thanks [@huang-julien](https://github.com/huang-julien)! - The canvas and the docs agree on what a story renders. An empty `<Template>` renders nothing in both, and a story that sets `:play` to `undefined` runs the `play` function of the story it extends.

- [#79](https://github.com/storybookjs/labs/pull/79) [`89ba740`](https://github.com/storybookjs/labs/commit/89ba7403e2edad036db393668d072ae35ef57f24) Thanks [@huang-julien](https://github.com/huang-julien)! - Keep the `<style scoped>` of stories files in `storybook build`.

- [#83](https://github.com/storybookjs/labs/pull/83) [`f002638`](https://github.com/storybookjs/labs/commit/f0026381a2c8ca43bd89020385dcf12c73d6ba9c) Thanks [@huang-julien](https://github.com/huang-julien)! - With `runtimeCompiler: false`, compile the `template` of decorators set on a `<Story>`, made with `defineComponent`, or picked by a condition. A warning lists the templates left as they are because they are not static strings, and the entries of `templateCompilation.include` that match nothing.
