# @storybook/addon-vue-csf

Write Storybook stories for Vue as single-file components. Each story is a `<Story>` in the template
of a `.stories.vue` file:

```html
<!-- src/Button.stories.vue -->
<script setup lang="ts">
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  const { Story } = preview.meta({ component: Button, args: { label: 'Button' } });
</script>

<template>
  <Story name="Primary" />
  <Story name="Large" :args="{ size: 'large' }" />
  <Story name="With icon">
    <template #icon>★</template>
  </Story>
</template>
```

The [example app](./examples/reka-ui) has stories for every feature below. The design is discussed in the [RFC](https://github.com/storybookjs/storybook/discussions/37542).

> [!WARNING]
> Experimental. The format can change in any release.

## Getting started

Requirements:

- Node 22.19 or later
- Storybook 11 with `@storybook/vue3-vite`
- Vue 3.5
- Vite 6.3 or later, with `@vitejs/plugin-vue` 5.2 or later

Install the package:

```sh
pnpm add -D @storybook/addon-vue-csf
```

Add the addon and the stories files to `.storybook/main.ts`:

```ts
// .storybook/main.ts
import { defineMain } from '@storybook/vue3-vite/node';

export default defineMain({
  framework: '@storybook/vue3-vite',
  stories: ['../src/**/*.stories.vue', '../src/**/*.stories.ts'],
  addons: ['@storybook/addon-docs', '@storybook/addon-vue-csf'],
});
```

Create the preview with `definePreview`, and add the addon to it for the types of `Story` and `Template`:

```ts
// .storybook/preview.ts
import addonDocs from '@storybook/addon-docs';
import vueCsf from '@storybook/addon-vue-csf';
import { definePreview } from '@storybook/vue3-vite';

export default definePreview({
  addons: [addonDocs(), vueCsf()],
});
```

To import the preview as `#.storybook/preview` from any folder, add it to `package.json`. A relative
path works too.

```json
{
  "imports": {
    "#.storybook/preview": "./.storybook/preview.ts"
  }
}
```

## Writing stories

### The meta

Call `preview.meta()` once, at the top level of `<script setup>`, and take `Story` from it. It takes the same object as in a `.stories.ts` file, except for `render`, `includeStories` and `excludeStories`.

The call runs once for the file, outside the component. Its argument can use imports, but not the variables of `<script setup>`. Declare what it needs in a plain `<script>`:

```html
<script lang="ts">
  const sizes = ['small', 'large'];
</script>

<script setup lang="ts">
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  const { Story } = preview.meta({
    title: 'Forms/Button',
    component: Button,
    args: { label: 'Button' },
    argTypes: { size: { options: sizes } },
  });
</script>
```

Storybook reads `title`, `id`, `tags` and `component` without running the file. Write the first three
as literals, and `component` as the name of a component.

### `<Story>` props

| Prop          | Description                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | Name in the sidebar. `With icon` is exported as `WithIcon`.                                                                       |
| `export-name` | Export name, when the one made from `name` is not valid or is already used in the file. A story needs a `name`, this one or both. |
| `extend`      | Name or export name of a story of the same file to start from.                                                                    |
| `tags`        | Tags of the story, as an array of string literals: `:tags="['autodocs']"`.                                                        |
| `as-child`    | Render the content of the `<Story>` as is, without the component.                                                                 |

The other annotations of a story are props too: `:args`, `:arg-types`, `:parameters`, `:globals`,
`:decorators`, `:loaders`, `:before-each`, `:after-each` and `:play`.

The props of the table are read without running the file, so they have to be static. For the same
reason, `v-if`, `v-for` and `v-bind="object"` are not allowed on a `<Story>`.

### What a story renders

By default, a story renders the `component` of the meta with its args. Slots written in the `<Story>` are passed to the component:

```html
<template>
  <Story name="Primary" />

  <Story name="With icon">
    Save
    <template #icon>★</template>
  </Story>
</template>
```

Use the `#template` slot to write the whole story. It gets the `args`, and the Storybook `context`:

```html
<template>
  <Story name="In a toolbar">
    <template #template="{ args }">
      <div role="toolbar">
        <button v-bind="args" />
        <button label="Cancel" />
      </div>
    </template>
  </Story>
</template>
```

Use `as-child` for markup that needs neither the component nor the args:

```html
<template>
  <Story name="Group" as-child>
    <button label="Yes" />
    <button label="No" />
  </Story>
</template>
```

To render several stories the same way, take `Template` from the meta call. `<Template>` renders every
story of the file that has no content of its own:

```html
<script setup lang="ts">
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  const { Story, Template } = preview.meta({ component: Button, args: { label: 'Button' } });
</script>

<template>
  <template v-slot="{ args }">
    <form><button v-bind="args" /></form>
  </template>

  <Story name="Primary" />
  <Story name="Large" :args="{ size: 'large' }" />
</template>
```

The root of the template can only hold `<Story>`, one `<Template>` and comments.

### Extend a story

`extend` starts from the args, the other annotations and the content of another story of the file:

```html
<template>
  <Story name="Large" :args="{ size: 'large' }" />
  <Story name="Large disabled" extend="Large" :args="{ disabled: true }" />
</template>
```

### Use state

Stories can use everything `<script setup>` declares. Each story on screen has its own state:

```html
<script setup lang="ts">
  import { ref } from 'vue';
  import preview from '#.storybook/preview';
  import Counter from './Counter.vue';

  const { Story } = preview.meta({ component: Counter, args: { label: 'Clicks' } });

  const count = ref(0);
</script>

<template>
  <Story name="Click count" :args="{ count, onClick: () => count++ }" />
</template>
```

When `count` changes, the story renders again and Controls shows the new value. Controls can still
edit it: the last change wins.

The script also runs once outside of any story, to read the stories. So it cannot use top-level
`await`, or depend on what a decorator provides. `inject()` works with what the `setup()` of the
preview provides.

The `setup()` functions of the preview run for that read too. There is no story yet, so their second
argument, the story context, is `undefined`. A third argument, which only the read passes, has the
import path of the stories file as `fileName`, and as `parameters` those of the preview merged with
those of `preview.meta()`. The parameters set on a `<Story>` are not known yet.

```ts
// .storybook/preview.ts
import type { StoriesReadInfo } from '@storybook/addon-vue-csf';
import { setup } from '@storybook/vue3';

setup((app, storyContext, readInfo?: StoriesReadInfo) => {
  // `parameters.fileName` is the import path of the stories file, as for a story in Storybook.
  const parameters = storyContext?.parameters ?? readInfo?.parameters;
  // …
});
```

### Play functions

Write the `play` function in the template, or in the script with the types of the story:

```html
<script setup lang="ts">
  import type { StoryContext } from '@storybook/addon-vue-csf';
  import { expect, fn } from 'storybook/test';
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  const { Story } = preview.meta({ component: Button, args: { label: 'Button', onClick: fn() } });

  const click = async ({ args, canvas, userEvent }: StoryContext<typeof Story>) => {
    await userEvent.click(canvas.getByRole('button'));
    await expect(args.onClick).toHaveBeenCalledOnce();
  };
</script>

<template>
  <Story name="Click" :play="click" />
</template>
```

`Args<typeof Story>` gives the type of the args alone.

⚠️ `play` functions cannot call `mount`.
Use `:before-each` for what has to run before the story is mounted. Only `play` sees the state of the story on screen: to share state with the other functions, such as `:before-each` and `:loaders`, declare it in a plain `<script>`.

### Document stories

Autodocs shows the JSDoc of the meta call as the description of the component, and the HTML comment above a `<Story>` as the description of the story:

```html
<script setup lang="ts">
  import preview from '#.storybook/preview';
  import Button from './Button.vue';

  /** Runs an action when the user clicks it. */
  const { Story } = preview.meta({
    component: Button,
    args: { label: 'Button' },
    tags: ['autodocs'],
  });
</script>

<template>
  <!-- Use it for the main action of a page. -->
  <Story name="Primary" />
</template>
```

These descriptions and the [`snippet`](#snippet) option need the docgen server of Storybook, which is on by default (`features.docgenServer`).

## Options

Set the options in `.storybook/main.ts`:

```ts
// .storybook/main.ts
addons: [
  {
    name: '@storybook/addon-vue-csf',
    options: { runtimeCompiler: false },
  },
],
```

### `runtimeCompiler`

- Type: `boolean`
- Default: `true`

By default, Storybook uses the build of Vue that includes the template compiler. Set it to `false` to use the smaller runtime-only build, like most apps do.

Vue then cannot compile a string `template` in the browser. The addon compiles at build time those of the components that `render` functions and `decorators` return:

```ts
decorators: [() => ({ template: '<div class="frame"><story /></div>' })];
```

A `template` that is not a static string cannot be compiled: the addon will log a warning.

### `templateCompilation`

- Type: `false | { include?: (string | RegExp)[] }`
- Default: `{}`

Only used with `runtimeCompiler: false`. `include` lists the files, folders and packages where the `template` of every returned component is compiled, such as a file of shared decorators:

```ts
options: {
  runtimeCompiler: false,
  templateCompilation: { include: ['src/decorators.ts', 'my-design-system'] },
}
```

Paths start from the `root` of Vite. Set `templateCompilation` to `false` to compile nothing.

### `snippet`

- Type: `(snippet: string, context: SnippetContext) => string | undefined`

Changes the code snippet of each story in the docs. Return `undefined` to keep it as is. For example, to remove the import of components that your app imports automatically:

```ts
options: {
  snippet: (snippet, { importStatement }) =>
    importStatement &&
    snippet
      .replace(`${importStatement}\n`, '')
      // The block is empty when the component was its only import.
      .replace(/<script[^>]*>\n<\/script>\n\n/, ''),
}
```

`context` has the `story` (`id`, `name` and `exportName`), the `importPath` of the stories file, the `componentName` and the `importStatement` of the component, if there is one.
