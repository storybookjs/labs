import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import '@storybook/vue3/internal/register-print-hole';

import { buildStoryDocsPayload } from '@storybook/vue3/internal/docgen';
import { dirname, join } from 'pathe';
import { fillTemplate, getPrintHole } from 'storybook/internal/docs-tools';
import type { DocgenPayload, IndexEntry, StoryDocsProvider } from 'storybook/internal/types';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import { createVueCsfStoryDocsProvider, DOCGEN_WORKER } from './story-docs.ts';

vi.mock('storybook/internal/common', async (importOriginal) => ({
  ...(await importOriginal<typeof import('storybook/internal/common')>()),
  resolvePathInStorybookCache: (name: string) =>
    join(process.cwd(), 'node_modules/.cache/test', name),
}));

/** What docgen says of `Card.vue`, as far as snippets read it. */
const docgenOfCard = (id: string): DocgenPayload => ({
  id,
  name: 'Card',
  path: './src/Card.stories.vue',
  jsDocTags: {},
  argTypes: Object.fromEntries(
    Object.entries({ heading: 'props', size: 'props', default: 'slots', footer: 'slots' }).map(
      ([name, category]) => [
        name,
        { name, table: { category }, type: { name: 'other', value: 'unknown' } },
      ]
    )
  ),
});

const cwd = process.cwd();
let root: string | undefined;
afterEach(() => {
  process.chdir(cwd);
  if (root) rmSync(root, { recursive: true, force: true });
});

/**
 * The story docs of a stories file, as docs show them: the Vue renderer's snippets of the CSF
 * file the addon writes, through the addon's provider.
 */
async function storyDocsOf(script: string, template: string) {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'vue-csf-snippets-')));
  const files = {
    'src/Card.vue':
      '<script setup lang="ts">\ndefineProps<{ heading?: string; size?: number }>();\n</script>\n<template><section><h2>{{ heading }}</h2><slot /><slot name="footer" /></section></template>\n',
    'src/Card.stories.vue': `<script setup lang="ts">\nimport preview from '#.storybook/preview';\nimport Card from './Card.vue';\n${script}\n</script>\n\n<template>\n${template}\n</template>\n`,
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  process.chdir(root);

  const renderer: StoryDocsProvider = {
    extract: (input) =>
      buildStoryDocsPayload(input, { readDocgen: async (id) => docgenOfCard(id) }),
  };
  const provider = await createVueCsfStoryDocsProvider()(renderer, {
    presets: { apply: async () => [{ moduleSpecifier: DOCGEN_WORKER }] },
  } as never);
  const payload = await provider.extract({
    entry: {
      type: 'story',
      subtype: 'story',
      id: 'card--a',
      name: 'A',
      title: 'Card',
      importPath: './src/Card.stories.vue',
      exportName: 'A',
      tags: [],
    } as IndexEntry,
  });
  return payload!.stories;
}

/** Each story of a stories file as docs show it, by name. */
async function snippetsOf(script: string, template: string) {
  return Object.fromEntries(
    Object.values(await storyDocsOf(script, template)).map(
      ({ name, description, snippet, warning }) => [
        name,
        {
          ...(description !== undefined && { description }),
          ...(snippet !== undefined && { snippet }),
          ...(warning !== undefined && { warning }),
        },
      ]
    )
  );
}

const META = `const { Story } = preview.meta({ component: Card, args: { heading: 'Meta' } });`;

describe('the snippets of a stories file', () => {
  it('prints the component with the args of each story', async () => {
    expect(
      await snippetsOf(
        META,
        [
          '<!-- The args of the meta and of the story. -->',
          `<Story name="Args" :args="{ heading: 'Hello', size: 2 }" />`,
          `<Story name="Extended" extend="Args" :args="{ size: 3 }" />`,
          `<Story name="Slot args" :args="{ default: 'Body', footer: 'Footer' }" />`,
        ].join('\n')
      )
    ).toMatchInlineSnapshot(`
      {
        "Args": {
          "description": "The args of the meta and of the story.",
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Hello" :size="2" />
      </template>",
        },
        "Extended": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Hello" :size="3" />
      </template>",
        },
        "Slot args": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta">
          Body
          <template #footer>
            Footer
          </template>
        </Card>
      </template>",
        },
      }
    `);
  });

  it('prints the content of a <Story> in the slots of the component', async () => {
    expect(
      await snippetsOf(
        META,
        [
          `<Story name="Default slot" :args="{ size: 2 }">\n  <b>Body</b>\n</Story>`,
          `<Story name="Named slots">\n  Body\n  <template #footer>Footer</template>\n</Story>`,
          `<Story name="Slot on the story" #footer>Footer</Story>`,
          `<Story name="Extended" extend="Default slot" :args="{ heading: 'Child' }" />`,
        ].join('\n')
      )
    ).toMatchInlineSnapshot(`
      {
        "Default slot": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta" :size="2">
          <b>Body</b>
        </Card>
      </template>",
        },
        "Extended": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Child" :size="2">
          <b>Body</b>
        </Card>
      </template>",
        },
        "Named slots": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta">
          Body
          <template #footer>Footer</template>
        </Card>
      </template>",
        },
        "Slot on the story": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta">
          <template #footer>
            Footer
          </template>
        </Card>
      </template>",
        },
      }
    `);
  });

  it('prints the `#template` of a <Story> and the markup of an `as-child` story as written', async () => {
    expect(
      await snippetsOf(
        META,
        [
          `<Story name="Own template" :args="{ size: 2 }">\n  <template #template="{ args }">\n    <div class="wrap"><Card v-bind="args">Body</Card></div>\n  </template>\n</Story>`,
          `<Story name="As child" as-child>\n  <Card heading="Static"><i>Body</i></Card>\n</Story>`,
        ].join('\n')
      )
    ).toMatchInlineSnapshot(`
      {
        "As child": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Static"><i>Body</i></Card>
      </template>",
        },
        "Own template": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <div class="wrap"><Card heading="Meta" :size="2">Body</Card></div>
      </template>",
        },
      }
    `);
  });

  it('prints the <Template> of the file for the stories without slots of their own', async () => {
    expect(
      await snippetsOf(
        `const { Story, Template } = preview.meta({ component: Card, args: { heading: 'Meta' } });`,
        [
          `<Template v-slot="{ args }">\n  <div class="wrap"><Card v-bind="args" /></div>\n</Template>`,
          `<Story name="From the template" :args="{ size: 2 }" />`,
          `<Story name="Slot arg" :args="{ default: 'Body' }" />`,
          `<Story name="Own slot"><b>Body</b></Story>`,
          `<Story name="Own template">\n  <template #template="{ args }"><Card v-bind="args" /></template>\n</Story>`,
        ].join('\n')
      )
    ).toMatchInlineSnapshot(`
      {
        "From the template": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <div class="wrap"><Card heading="Meta" :size="2" /></div>
      </template>",
        },
        "Own slot": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta">
          <b>Body</b>
        </Card>
      </template>",
        },
        "Own template": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta" />
      </template>",
        },
        "Slot arg": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <div class="wrap"><Card heading="Meta">
                            Body
                          </Card></div>
      </template>",
        },
      }
    `);
  });

  it('warns about what a snippet takes from the scripts', async () => {
    expect(
      await snippetsOf(
        `import { ref } from 'vue';\nconst count = ref(0);\n${META}`,
        [
          `<Story name="Script state">\n  <button @click="count++">{{ count }}</button>\n</Story>`,
          `<Story name="Static" as-child><p>{{ count }}</p></Story>`,
        ].join('\n')
      )
    ).toMatchInlineSnapshot(`
      {
        "Script state": {
          "snippet": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Meta">
          <button @click="count++">{{ count }}</button>
        </Card>
      </template>",
          "warning": "The snippet uses \`count\` from the stories file, which it does not declare.",
        },
        "Static": {
          "snippet": "<template>
        <p>{{ count }}</p>
      </template>",
          "warning": "The snippet uses \`count\` from the stories file, which it does not declare.",
        },
      }
    `);
  });

  it('gives the template the live snippet is filled from, with the paths of the stories file', async () => {
    const stories = await storyDocsOf(
      META,
      [
        `<Story name="Args" :args="{ heading: 'Hello', size: 2 }" />`,
        `<Story name="Own template">\n  <template #template="{ args }"><div class="wrap"><Card v-bind="args" /></div></template>\n</Story>`,
        `<Story name="As child" as-child><Card heading="Static" /></Story>`,
      ].join('\n')
    );
    expect(Object.fromEntries(Object.values(stories).map(({ name, template }) => [name, template])))
      .toMatchInlineSnapshot(`
      {
        "Args": [
          "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card",
          {
            "arg": "heading",
            "kind": "attr",
            "space": " ",
            "text": " heading="Hello"",
          },
          {
            "arg": "size",
            "kind": "attr",
            "space": " ",
            "text": " :size="2"",
          },
          {
            "except": [
              "heading",
              "size",
              "default",
              "footer",
            ],
            "kind": "props",
            "separator": " ",
            "space": " ",
            "spread": true,
            "text": "",
          },
          {
            "closing": " />",
            "indent": "    ",
            "kind": "slots",
            "slots": [
              "default",
              "footer",
            ],
            "spread": true,
            "tag": "Card",
            "text": " />",
          },
          "
      </template>",
        ],
        "As child": [
          "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Static" />
      </template>",
        ],
        "Own template": [
          "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <div class="wrap"><Card",
          {
            "arg": "heading",
            "kind": "attr",
            "space": " ",
            "text": " heading="Meta"",
          },
          {
            "except": [
              "heading",
              "default",
              "footer",
            ],
            "kind": "props",
            "separator": " ",
            "space": " ",
            "spread": true,
            "text": "",
          },
          " /></div>
      </template>",
        ],
      }
    `);
  });

  it('follows the controls: the template filled with the args that changed', async () => {
    const stories = await storyDocsOf(
      META,
      [
        `<Story name="Args" :args="{ heading: 'Hello', size: 2 }" />`,
        `<Story name="Own template">\n  <template #template="{ args }"><div class="wrap"><Card v-bind="args" /></div></template>\n</Story>`,
      ].join('\n')
    );
    const changes = { args: { heading: 'Changed', default: 'Body' }, unset: ['size'] };
    expect(
      Object.fromEntries(
        Object.values(stories).map(({ name, template }) => [
          name,
          fillTemplate(template!, changes, getPrintHole()!),
        ])
      )
    ).toMatchInlineSnapshot(`
      {
        "Args": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <Card heading="Changed">
          Body
        </Card>
      </template>",
        "Own template": "<script lang="ts" setup>
      import Card from './Card.vue';
      </script>

      <template>
        <div class="wrap"><Card heading="Changed" /></div>
      </template>",
      }
    `);
  });
});
