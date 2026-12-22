import { expect, it } from 'vite-plus/test';

import { analyze, sfc } from './__test__/helpers.ts';
import type { StaticStory } from '../../shared/static-story.ts';
import { resolveStories } from './resolve.ts';

const script = `import preview from '#.storybook/preview';\nconst { Story, Template } = preview.meta({});`;

/** The resolution of a story that renders its own content. */
const own = (exportName: string, rest: Partial<StaticStory>): StaticStory => ({
  exportName,
  chain: [exportName],
  content: exportName,
  render: 'component',
  slots: [],
  ...rest,
});

it.each<[string, string, StaticStory[]]>([
  ['a story without content', '<Story name="A" />', [own('A', {})]],
  [
    'a story without content, with a <Template>',
    '<Story name="A" /><Template>t</Template>',
    [own('A', { render: 'fileTemplate' })],
  ],
  [
    'a story without content, with an empty <Template>',
    '<Story name="A" /><Template></Template>',
    [own('A', { render: 'fileTemplate' })],
  ],
  ['a story that only holds a comment', '<Story name="A"><!-- note --></Story>', [own('A', {})]],
  [
    'a default slot',
    '<Story name="A">body</Story>',
    [own('A', { render: 'slots', slots: ['default'] })],
  ],
  [
    'a named slot alone',
    '<Story name="A"><template #footer>f</template></Story>',
    [own('A', { render: 'slots', slots: ['footer'] })],
  ],
  [
    'a `#template` slot, over the other slots and `as-child`',
    '<Story name="A" as-child>body<template #template>t</template></Story>',
    [own('A', { render: 'template' })],
  ],
  [
    '`as-child`',
    '<Story name="A" as-child><p>static</p></Story>',
    [own('A', { render: 'asChild' })],
  ],
  [
    'the nearest content along `extend`',
    '<Story name="P"><template #template>t</template></Story><Story name="Q" extend="P" />' +
      '<Story name="A" extend="Q">body</Story><Story name="B" extend="A" />',
    [
      own('P', { render: 'template' }),
      { ...own('Q', { render: 'template' }), chain: ['Q', 'P'], content: 'P' },
      { ...own('A', { render: 'slots', slots: ['default'] }), chain: ['A', 'Q', 'P'] },
      {
        ...own('B', { render: 'slots', slots: ['default'] }),
        chain: ['B', 'A', 'Q', 'P'],
        content: 'A',
      },
    ],
  ],
  [
    'a slot on the story with content',
    '<Story name="A" #footer>f</Story>',
    [own('A', { render: 'slots', slots: ['footer'] })],
  ],
  [
    'a slot on the story without content, which takes the content it extends',
    '<Story name="P">body</Story><Story name="A" extend="P" #footer> </Story>' +
      '<Story name="B" extend="P" #footer />',
    [
      own('P', { render: 'slots', slots: ['default'] }),
      { ...own('A', { render: 'slots', slots: ['default'] }), chain: ['A', 'P'], content: 'P' },
      { ...own('B', { render: 'slots', slots: ['default'] }), chain: ['B', 'P'], content: 'P' },
    ],
  ],
  [
    'an empty `<template #footer>`, over the content it extends',
    '<Story name="P">body</Story><Story name="A" extend="P"><template #footer></template></Story>',
    [
      own('P', { render: 'slots', slots: ['default'] }),
      { ...own('A', { render: 'slots', slots: ['footer'] }), chain: ['A', 'P'] },
    ],
  ],
  [
    'the `extend` of a story later in the file',
    '<Story name="A" extend="P" /><Story name="P">body</Story>',
    [
      { ...own('A', { render: 'slots', slots: ['default'] }), chain: ['A', 'P'], content: 'P' },
      own('P', { render: 'slots', slots: ['default'] }),
    ],
  ],
  [
    'own slots, over a <Template>',
    '<Template>t</Template><Story name="A">body</Story>',
    [own('A', { render: 'slots', slots: ['default'] })],
  ],
  [
    'a child `as-child`, over the slots it extends',
    '<Story name="P">body</Story><Story name="A" extend="P" as-child />',
    [
      own('P', { render: 'slots', slots: ['default'] }),
      { ...own('A', { render: 'asChild' }), chain: ['A', 'P'], content: 'P' },
    ],
  ],
  [
    'an inherited `#template`, over the child `as-child`',
    '<Story name="P"><template #template>t</template></Story><Story name="A" extend="P" as-child />',
    [
      own('P', { render: 'template' }),
      { ...own('A', { render: 'template' }), chain: ['A', 'P'], content: 'P' },
    ],
  ],
  [
    'an inherited `as-child`, and `as-child="false"` over it',
    '<Story name="P" as-child>static</Story><Story name="A" extend="P" />' +
      '<Story name="B" extend="A" :as-child="false" />',
    [
      own('P', { render: 'asChild' }),
      { ...own('A', { render: 'asChild' }), chain: ['A', 'P'], content: 'P' },
      {
        ...own('B', { render: 'slots', slots: ['default'] }),
        chain: ['B', 'A', 'P'],
        content: 'P',
      },
    ],
  ],
])('resolves %s', (_, template, expected) => {
  expect(resolveStories(analyze(sfc(script, template)))).toEqual(expected);
});
