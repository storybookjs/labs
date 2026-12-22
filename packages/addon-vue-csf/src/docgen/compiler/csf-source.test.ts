import { readFileSync } from 'node:fs';

import { loadCsf } from 'storybook/internal/csf-tools';
import { describe, expect, it } from 'vite-plus/test';

import { sfcToCsfSource } from './csf-source.ts';

const filename = '/project/src/Button.stories.vue';
const fixture = readFileSync(
  new URL('../../__fixtures__/Button.stories.vue', import.meta.url),
  'utf8'
);
const toAbsolute = (source: string) =>
  source.startsWith('./') ? `/project/src/${source.slice(2)}` : source;

const sfc = (script: string, template: string, plainScript = '') =>
  `${plainScript && `<script lang="ts">\n${plainScript}\n</script>\n`}<script setup lang="ts">\nimport preview from '#.storybook/preview';\n${script}\n</script>\n<template>\n${template}\n</template>\n`;
const card = `import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card });`;

/** The CSF text, checked to be one core reads. */
const csfOf = (source: string) => {
  const { code } = sfcToCsfSource(source, filename);
  loadCsf(code, { fileName: 'a.stories.ts', makeTitle: (title) => title ?? 'Title' }).parse();
  return code;
};
const storiesOf = (source: string) =>
  sfcToCsfSource(source, filename).stories.map(({ name, snippet, warnings }) => ({
    name,
    ...(snippet !== undefined && { snippet }),
    warnings,
  }));

describe('sfcToCsfSource', () => {
  it('writes a CSF file the renderer reads: imports, a default export and one export per story', () => {
    const { code } = sfcToCsfSource(fixture, filename, { rewriteImport: toAbsolute });
    expect(code).toMatchInlineSnapshot(`
      "import { ref } from 'vue';
      import Button from '/project/src/Button.vue';

      export default {
        title: "Atoms/Button",
        component: Button,
        args: { label: 'Button' },
        tags: ['autodocs'],
      };

      export const Primary = {
        name: "Primary",
        args: { variant: 'primary' },
        render: (args) => ({
          components: { Button },
          setup() {
            return { args };
          },
          template: "<Button v-bind=\\"args\\" />",
        }),
      };

      /** children are forwarded to the component's slots */
      export const WithIcon = {
        name: "With icon",
        args: { variant: 'primary', "default": undefined, "badge": undefined },
        render: (args) => ({
          components: { Button },
          setup() {
            return { args };
          },
          template: "<Button v-bind=\\"args\\">\\n  <i>*</i> Star\\n  <template #badge=\\"{ value }\\">{{ value }}</template>\\n</Button>",
        }),
      };

      export const Counter = {
        name: "Counter",
        args: {  },
        render: (args) => ({
          components: { Button },
          setup() {
            return { args };
          },
          template: "<Button v-bind=\\"args\\" @click=\\"count++\\">Clicked {{ count }}</Button>",
        }),
      };

      export const Guidelines = {
        name: "Guidelines",
        args: {  },
        render: (args) => ({
          components: {  },
          setup() {
            return { args };
          },
          template: "<p>Use one primary button per view.</p>",
        }),
      };

      export const PrimaryDisabled = {
        name: "Primary disabled",
        args: { variant: 'primary', disabled: true },
        render: (args) => ({
          components: { Button },
          setup() {
            return { args };
          },
          template: "<Button v-bind=\\"args\\" />",
        }),
      };
      "
    `);
    const csf = loadCsf(code, {
      fileName: 'a.stories.ts',
      makeTitle: (title) => title ?? '',
    }).parse();
    expect(csf.meta).toMatchObject({ title: 'Atoms/Button', component: 'Button' });
    expect(Object.keys(csf._stories)).toEqual([
      'Primary',
      'WithIcon',
      'Counter',
      'Guidelines',
      'PrimaryDisabled',
    ]);
  });

  it('builds the snippet of an `as-child` story itself, and warns about script locals', () => {
    expect(sfcToCsfSource(fixture, filename).stories).toMatchInlineSnapshot(`
      [
        {
          "exportName": "Primary",
          "name": "Primary",
          "warnings": [],
        },
        {
          "exportName": "WithIcon",
          "name": "With icon",
          "warnings": [],
        },
        {
          "exportName": "Counter",
          "name": "Counter",
          "warnings": [
            "The snippet uses \`count\` from the stories file, which it does not declare.",
          ],
        },
        {
          "exportName": "Guidelines",
          "name": "Guidelines",
          "snippet": "<template>
        <p>Use one primary button per view.</p>
      </template>",
          "warnings": [],
        },
        {
          "exportName": "PrimaryDisabled",
          "name": "Primary disabled",
          "warnings": [],
        },
      ]
    `);
  });

  it('keeps the JSDoc of the meta call and turns the comment above a <Story> into JSDoc', () => {
    expect(
      csfOf(
        sfc(
          `import Card from './Card.vue';\n/** A card. */\nconst { Story } = preview.meta({ component: Card });`,
          '<!-- The first story. -->\n<Story name="A" />\n<Story name="B" />'
        )
      )
    ).toMatchInlineSnapshot(`
      "import Card from './Card.vue';

      /** A card. */
      export default {
        component: Card,
      };

      /** The first story. */
      export const A = {
        name: "A",
        args: {  },
      };

      export const B = {
        name: "B",
        args: {  },
      };
      "
    `);
  });

  it('keeps comments in production too', () => {
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(
        csfOf(
          sfc(`const { Story } = preview.meta({});`, '<!-- Described. -->\n<Story name="Prod" />')
        )
      ).toMatchInlineSnapshot(`
        "
        export default {
        };

        /** Described. */
        export const Prod = {
          name: "Prod",
          args: {  },
        };
        "
      `);
    } finally {
      process.env.NODE_ENV = env;
    }
  });

  it('strips the leading `*` of comment lines and skips tool directives', () => {
    expect(
      csfOf(
        sfc(
          `const { Story } = preview.meta({});`,
          [
            '<!--\n  * Line one.\n  * Line two.\n-->\n<Story name="A" />',
            '<!-- Kept. -->\n<!-- eslint-disable-next-line vue/no-x -->\n<Story name="B" />',
            '<!-- prettier-ignore -->\n<Story name="C" />',
            '<!-- @ts-expect-error -->\n<Story name="D" />',
            '<!-- v8 ignore next -->\n<!-- istanbul ignore next -->\n<Story name="E" />',
          ].join('\n')
        )
      )
    ).toMatchInlineSnapshot(`
      "
      export default {
      };

      /** Line one.
      Line two. */
      export const A = {
        name: "A",
        args: {  },
      };

      /** Kept. */
      export const B = {
        name: "B",
        args: {  },
      };

      export const C = {
        name: "C",
        args: {  },
      };

      export const D = {
        name: "D",
        args: {  },
      };

      export const E = {
        name: "E",
        args: {  },
      };
      "
    `);
  });

  describe('the meta', () => {
    it('reads it through the TypeScript around it', () => {
      expect(
        csfOf(
          sfc(
            `import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card, title: 'Cards' } satisfies Record<string, unknown>);`,
            '<Story name="A" />'
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          component: Card,
          title: "Cards",
        };

        export const A = {
          name: "A",
          args: {  },
        };
        "
      `);
    });

    it('writes quoted and computed keys as plain ones', () => {
      expect(
        csfOf(
          sfc(
            `import Card from './Card.vue';\nconst { Story } = preview.meta({ 'title': 'Quoted', ['component']: Card, "tags": ['x'] });`,
            '<Story name="A" />'
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          title: "Quoted",
          component: Card,
          tags: ['x'],
        };

        export const A = {
          name: "A",
          args: {  },
        };
        "
      `);
    });

    it('writes a `title` and an `id` given as template literals as string literals', () => {
      expect(
        csfOf(
          sfc(
            "import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card, title: `Tpl/Card`, id: `fixed` });",
            '<Story name="A" />'
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          component: Card,
          title: "Tpl/Card",
          id: "fixed",
        };

        export const A = {
          name: "A",
          args: {  },
        };
        "
      `);
    });
  });

  describe('imports', () => {
    it('imports a name once when both script blocks import it', () => {
      expect(
        csfOf(
          sfc(
            `import Card from './Card.vue';\nconst { Story } = preview.meta({ component: Card });`,
            '<Story name="A" />',
            `import Card from './Card.vue';\nimport { shared } from './shared.ts';`
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';
        import { shared } from './shared.ts';

        export default {
          component: Card,
        };

        export const A = {
          name: "A",
          args: {  },
        };
        "
      `);
    });

    it('leaves out types and imports for their side effects', () => {
      expect(
        csfOf(
          sfc(
            `import './style.css';\nimport type { Size } from './types.ts';\nimport Card, { type Primary, sizes as allSizes } from './Card.vue';\nconst { Story } = preview.meta({ component: Card });`,
            '<Story name="Primary" />'
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';
        import { sizes as allSizes } from './Card.vue';

        export default {
          component: Card,
        };

        export const Primary = {
          name: "Primary",
          args: {  },
        };
        "
      `);
    });

    it('writes import sources with quotes in them as valid strings', () => {
      const source = sfc(
        `import Card from './it\\'s/Card.vue';\nconst { Story } = preview.meta({ component: Card });`,
        '<Story name="A" as-child><Card /></Story>'
      );
      const { code, stories } = sfcToCsfSource(source, filename, { rewriteImport: toAbsolute });
      expect(code).toMatchInlineSnapshot(`
        "import Card from "/project/src/it's/Card.vue";

        export default {
          component: Card,
        };

        export const A = {
          name: "A",
          args: {  },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card />",
          }),
        };
        "
      `);
      expect(stories[0]!.snippet).toMatchInlineSnapshot(`
        "<script lang="ts" setup>
        import Card from "./it's/Card.vue";
        </script>

        <template>
          <Card />
        </template>"
      `);
    });

    it('gives the snippet the imports its template uses, components or not', () => {
      const source = sfc(
        `import Card from './Card.vue';\nimport { label } from './labels.ts';\nconst { Story } = preview.meta({ component: Card });`,
        '<Story name="Static" as-child><b>{{ label }}</b></Story>\n<Story name="Slot"><i>{{ label }}</i></Story>'
      );
      expect(csfOf(source)).toMatchInlineSnapshot(`
        "import Card from './Card.vue';
        import { label } from './labels.ts';

        export default {
          component: Card,
        };

        export const Static = {
          name: "Static",
          args: {  },
          render: (args) => ({
            components: {  },
            setup() {
              return { args, label };
            },
            template: "<b>{{ label }}</b>",
          }),
        };

        export const Slot = {
          name: "Slot",
          args: { "default": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args, label };
            },
            template: "<Card v-bind=\\"args\\">\\n  <i>{{ label }}</i>\\n</Card>",
          }),
        };
        "
      `);
      expect(storiesOf(source)).toMatchInlineSnapshot(`
        [
          {
            "name": "Static",
            "snippet": "<script lang="ts" setup>
        import { label } from './labels.ts';
        </script>

        <template>
          <b>{{ label }}</b>
        </template>",
            "warnings": [],
          },
          {
            "name": "Slot",
            "warnings": [],
          },
        ]
      `);
    });
  });

  describe('the plain script', () => {
    it('copies its `const` declarations only', () => {
      expect(
        csfOf(
          sfc(
            card,
            '<Story name="A" :args="{ label: LABEL, count: COUNT }" />\n<Story name="Loud" />',
            [
              `import { shared } from './shared.ts';`,
              `type Size = 'sm' | 'lg';`,
              `const LABEL = 'Label';`,
              `const SIZE: Size = 'sm';`,
              `let COUNT = 1;`,
              `COUNT = 2;`,
              `var total = 0;`,
              `function sizeOf(): Size { return SIZE; }`,
              `enum Kind { Main }`,
              `namespace NS { export const loud = 'loud'; }`,
              `declare const Loud: string;`,
              `console.log(shared);`,
              `export default { inheritAttrs: false };`,
            ].join('\n')
          )
        )
      ).toMatchInlineSnapshot(`
        "import { shared } from './shared.ts';
        import Card from './Card.vue';

        const LABEL = 'Label';
        const SIZE: Size = 'sm';

        export default {
          component: Card,
        };

        export const A = {
          name: "A",
          args: { label: LABEL, count: COUNT },
        };

        export const Loud = {
          name: "Loud",
          args: {  },
        };
        "
      `);
    });

    it('copies them from a JavaScript plain script too', () => {
      const source = `<script>\nconst LABEL = 'Label';\nlet count = 0;\n</script>\n${sfc(card, '<Story name="A" :args="{ label: LABEL }" />')}`;
      expect(csfOf(source)).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        const LABEL = 'Label';

        export default {
          component: Card,
        };

        export const A = {
          name: "A",
          args: { label: LABEL },
        };
        "
      `);
    });
  });

  describe('what a story renders', () => {
    it('merges args along `extend`, the story winning, and takes the content of the parent', () => {
      expect(
        csfOf(
          sfc(
            `import Card from './Card.vue';\nconst more = {};\nconst { Story } = preview.meta({ component: Card, args: { a: 1 } });`,
            `<Story name="A" :args="{ a: 2, b: 'x' }"><b>slot</b></Story>\n<Story name="B" extend="A" :args="{ b: 'y', ...more }" />`
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          component: Card,
          args: { a: 1 },
        };

        export const A = {
          name: "A",
          args: { a: 2, b: 'x', "default": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\">\\n  <b>slot</b>\\n</Card>",
          }),
        };

        export const B = {
          name: "B",
          args: { a: 2, b: 'y', ...more, "default": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\">\\n  <b>slot</b>\\n</Card>",
          }),
        };
        "
      `);
    });

    it('uses <Template> for the stories without content of their own', () => {
      expect(
        csfOf(
          sfc(
            `import Card from './Card.vue';\nconst { Story, Template } = preview.meta({ component: Card });`,
            `<Story name="A" />\n<Template v-slot="{ args }"><Card v-bind="args" class="x" /></Template>`
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          component: Card,
        };

        export const A = {
          name: "A",
          args: {  },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\" class=\\"x\\" />",
          }),
        };
        "
      `);
    });

    it('carries the slot directive of a <Story> into the template that forwards its content', () => {
      expect(
        csfOf(
          sfc(
            card,
            '<Story name="Scoped" v-slot="{ n }">{{ n }}</Story>\n<Story name="Named" #footer>F</Story>\n<Story name="Quoted" v-slot=\'{ n = "x" }\'>{{ n }}</Story>'
          )
        )
      ).toMatchInlineSnapshot(`
        "import Card from './Card.vue';

        export default {
          component: Card,
        };

        export const Scoped = {
          name: "Scoped",
          args: { "default": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\">\\n  <template #default=\\"{ n }\\">\\n    {{ n }}\\n  </template>\\n</Card>",
          }),
        };

        export const Named = {
          name: "Named",
          args: { "footer": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\">\\n  <template #footer>\\n    F\\n  </template>\\n</Card>",
          }),
        };

        export const Quoted = {
          name: "Quoted",
          args: { "default": undefined },
          render: (args) => ({
            components: { Card },
            setup() {
              return { args };
            },
            template: "<Card v-bind=\\"args\\">\\n  <template #default='{ n = \\"x\\" }'>\\n    {{ n }}\\n  </template>\\n</Card>",
          }),
        };
        "
      `);
    });
  });

  describe('warnings', () => {
    const warningsOf = (script: string, template: string) =>
      Object.fromEntries(
        sfcToCsfSource(sfc(script, template), filename).stories.map((story) => [
          story.exportName,
          story.warnings,
        ])
      );

    it('warns about components the stories file does not import and about other slot props', () => {
      expect(
        warningsOf(
          card,
          `<Story name="A"><template #template="props"><GlobalThing :x="props.args" /></template></Story>`
        )
      ).toMatchInlineSnapshot(`
        {
          "A": [
            "The template's props are named \`props\`; the snippet reads only \`{ args }\`.",
            "<GlobalThing> is not imported in the stories file.",
          ],
        }
      `);
    });

    it('does not warn about Vue built-ins or namespaced components, and counts the others', () => {
      const source = sfc(
        `import Card from './Card.vue';\nimport * as NS from './ns.ts';\nconst { Story } = preview.meta({ component: Card });`,
        `<Story name="A" as-child><Transition><KeepAlive><component :is="Card" /></KeepAlive></Transition><Teleport to="body"><Suspense><NS.Thing /></Suspense></Teleport><transition-group /><TransitionGroup /><keep-alive /><Missing /><Other /></Story>\n<Story name="B" as-child><Missing /></Story>`
      );
      expect(storiesOf(source)).toMatchInlineSnapshot(`
        [
          {
            "name": "A",
            "snippet": "<script lang="ts" setup>
        import * as NS from './ns.ts';
        import Card from './Card.vue';
        </script>

        <template>
          <Transition><KeepAlive><component :is="Card" /></KeepAlive></Transition><Teleport to="body"><Suspense><NS.Thing /></Suspense></Teleport><transition-group /><TransitionGroup /><keep-alive /><Missing /><Other />
        </template>",
            "warnings": [
              "<Missing>, <Other> are not imported in the stories file.",
            ],
          },
          {
            "name": "B",
            "snippet": "<template>
          <Missing />
        </template>",
            "warnings": [
              "<Missing> is not imported in the stories file.",
            ],
          },
        ]
      `);
    });

    it('warns about what a template takes from the scripts, however it is written', () => {
      expect(
        warningsOf(
          `import { defineComponent } from 'vue';\nimport Card from './Card.vue';\nconst Local = defineComponent({});\nconst heading = 'H';\nconst attr = 'title';\nconst fallback = 1;\nconst { Story } = preview.meta({ component: Card });`,
          [
            '<Story name="Component" as-child><Local /></Story>',
            '<Story name="Shorthand" as-child><Card :heading /></Story>',
            '<Story name="Dynamic argument" as-child><Card :[attr]="1" /></Story>',
            '<Story name="Slot default" as-child><Card #default="{ x = fallback }">{{ x }}</Card></Story>',
          ].join('\n')
        )
      ).toMatchInlineSnapshot(`
        {
          "Component": [
            "The snippet uses \`Local\` from the stories file, which it does not declare.",
          ],
          "DynamicArgument": [
            "The snippet uses \`attr\` from the stories file, which it does not declare.",
          ],
          "Shorthand": [
            "The snippet uses \`heading\` from the stories file, which it does not declare.",
          ],
          "SlotDefault": [
            "The snippet uses \`fallback\` from the stories file, which it does not declare.",
          ],
        }
      `);
    });

    it('scopes a slot prop to the content and a `v-for` alias to the element', () => {
      expect(
        warningsOf(
          `import Card from './Card.vue';\nconst value = 1;\nconst item = 2;\nconst n = 3;\nconst fallback = 4;\nconst slotName = 'footer';\nconst { Story } = preview.meta({ component: Card });`,
          [
            '<Story name="Own attribute" as-child><Card v-slot="{ value }" :x="value" /></Story>',
            '<Story name="Loop and slot" as-child><Card v-for="item in [1]" v-slot="{ x = item }">{{ x }}</Card></Story>',
            '<Story name="Loop default" as-child><p v-for="({ a = fallback }, i) of [{}]" :key="i">{{ a }}</p></Story>',
            '<Story name="Slot name" as-child><Card><template #[slotName]="{ x }">{{ x }}</template></Card></Story>',
            '<Story name="Story slot" v-slot="{ n = fallback }">{{ n }}</Story>',
          ].join('\n')
        )
      ).toMatchInlineSnapshot(`
        {
          "LoopAndSlot": [],
          "LoopDefault": [
            "The snippet uses \`fallback\` from the stories file, which it does not declare.",
          ],
          "OwnAttribute": [
            "The snippet uses \`value\` from the stories file, which it does not declare.",
          ],
          "SlotName": [
            "The snippet uses \`slotName\` from the stories file, which it does not declare.",
          ],
          "StorySlot": [
            "The snippet uses \`fallback\` from the stories file, which it does not declare.",
          ],
        }
      `);
    });

    it('does not warn about a name the template declares itself', () => {
      expect(
        warningsOf(
          `import Card from './Card.vue';\nconst value = 1;\nconst items = [1];\nconst { Story } = preview.meta({ component: Card });`,
          [
            '<Story name="Slot prop" as-child><Card v-slot="{ value }">{{ value }}</Card></Story>',
            '<Story name="Loop" as-child><p v-for="(value, index) in [1, 2]" :key="index">{{ value }}</p></Story>',
            '<Story name="Loop source" as-child><p v-for="item in items">{{ item }}</p></Story>',
          ].join('\n')
        )
      ).toMatchInlineSnapshot(`
        {
          "Loop": [],
          "LoopSource": [
            "The snippet uses \`items\` from the stories file, which it does not declare.",
          ],
          "SlotProp": [],
        }
      `);
    });
  });
});
