// Unit tests of the runtime of `@storybook/addon-vue-csf` (`internal/runtime`, as built). They need a DOM, so they run here, in the example's Vitest browser project, and not with the package's unit tests (Node).
import {
  getSlotArgs,
  metaOf,
  readStories,
  type StaticInfo,
  type StaticStory,
  storyComponents,
  VueCsfExtractionError,
} from '@storybook/addon-vue-csf/internal/runtime';
import type { StoriesReadInfo } from '@storybook/addon-vue-csf';
import type { setup } from '@storybook/vue3';
import { Channel } from 'storybook/internal/channels';
import {
  RESET_STORY_ARGS,
  STORY_FINISHED,
  UPDATE_STORY_ARGS,
} from 'storybook/internal/core-events';
import { addons } from 'storybook/internal/preview-api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type App,
  type Component,
  createApp,
  createCommentVNode,
  defineComponent,
  h,
  inject,
  nextTick,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  type Slots,
  type VNodeChild,
} from 'vue';

type Annotations = Record<string, unknown>;
type StoriesMeta = Parameters<typeof readStories>[2];
/** What `setup()` of `@storybook/vue3` accepts. */
type SetupFunction = Parameters<typeof setup>[0];
type PlayFunction = (context: Annotations) => unknown;

/** A component standing for the meta `component`: shows its props and its slots. */
const Card = defineComponent({
  name: 'Card',
  props: { title: String },
  setup(props, { slots }) {
    return () =>
      h('section', [
        h('h2', props.title),
        h('main', slots.default?.()),
        h('footer', slots.footer?.({ year: 2026 })),
      ]);
  },
});

/** `Story` and `Template`, as the meta call at module level gets them. */
const components = storyComponents({ input: { component: Card } });

/** What the compiler resolves for a story: by default, one that renders the meta component. */
const resolved = (exportName: string, rest: Partial<StaticStory> = {}): StaticStory => ({
  exportName,
  chain: [exportName],
  content: exportName,
  render: 'component',
  slots: [],
  ...rest,
});

/** A stories component: what plugin-vue compiles a `.stories.vue` file into, written by hand. */
function storiesComponent(
  render: (runtime: ReturnType<typeof storyComponents>) => VNodeChild
): Component {
  return defineComponent({
    setup() {
      return () => render(components);
    },
  });
}

let storyIds = 0;
const apps: App[] = [];
afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = '';
  delete (globalThis as { PLUGINS_SETUP_FUNCTIONS?: unknown }).PLUGINS_SETUP_FUNCTIONS;
});

/** Renders one story the way `@storybook/vue3` would: `render(args, context)`. */
async function renderStory(
  annotations: Annotations,
  {
    args = {} as Annotations,
    // `null` for no meta component: `undefined` takes the default.
    component = Card as Component | null,
    initialArgs = undefined as Annotations | undefined,
    id = `story-${++storyIds}`,
  } = {}
) {
  const playFunction = annotations.play as PlayFunction | undefined;
  const reactiveArgs = reactive({ ...args });
  const element = document.createElement('div');
  document.body.append(element);
  const context: Annotations = {
    id,
    component: component ?? undefined,
    playFunction,
    canvasElement: element,
    initialArgs,
    args: reactiveArgs,
  };
  // As Storybook does since 11.0: reading `argTypes` from the story context throws.
  Object.defineProperty(context, 'argTypes', {
    get() {
      throw new Error('`argTypes` is not part of the story context');
    },
  });
  const render = annotations.render as (args: Annotations, context: Annotations) => Component;
  const app = createApp({ render: () => h(render(reactiveArgs, context)) });
  app.mount(element);
  apps.push(app);
  await nextTick();
  return { element, context, args: reactiveArgs, app };
}

const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

describe('readStories', () => {
  it('reads the props of each story in one off-screen mount, then unmounts', async () => {
    let mounted = 0;
    let unmounted = 0;
    const play = () => {};
    const Stories = defineComponent({
      setup() {
        const { Story } = components;
        onMounted(() => mounted++);
        onUnmounted(() => unmounted++);
        return () => [
          h(Story, { name: 'A', args: { title: 'A' }, parameters: { p: 1 } }),
          h(Story, { name: 'B b', exportName: 'B', play, 'before-each': play }),
        ];
      },
    });
    const stories = await readStories(Stories, {
      stories: [resolved('A'), resolved('B')],
    });
    expect(stories.A).toMatchObject({ args: { title: 'A' }, parameters: { p: 1 } });
    expect(stories.A).not.toHaveProperty('name');
    expect(stories.A).not.toHaveProperty('play');
    expect(stories.B).toMatchObject({ beforeEach: play });
    expect(stories.B!.play).toBeTypeOf('function');
    expect([mounted, unmounted]).toEqual([1, 1]);
    expect(document.body.innerHTML.trim()).toBe('');
  });

  it('reads a component once, and again for a new (hot-updated) component', async () => {
    let reads = 0;
    const make = (title: string) =>
      defineComponent({
        setup() {
          reads++;
          return () => [h(components.Story, { name: 'A', args: { title } })];
        },
      });
    const info: StaticInfo = { stories: [resolved('A')] };
    const first = make('first');
    expect(await readStories(first, info)).toBe(await readStories(first, info));
    expect(reads).toBe(1);
    // A hot update evaluates the module again: a new component, read again.
    expect((await readStories(make('updated'), info)).A).toMatchObject({
      args: { title: 'updated' },
    });
    expect(reads).toBe(2);
  });

  it('reports a failed read with the file and the cause, without reading again', async () => {
    let reads = 0;
    const Stories = defineComponent({
      setup() {
        reads++;
        throw new Error('boom');
      },
    });
    const info = { filename: 'X.stories.vue', stories: [resolved('A')] };
    for (let i = 0; i < 2; i++) {
      await expect(readStories(Stories, info)).rejects.toThrow(
        /X\.stories\.vue failed while its stories were read.*Cause: boom/
      );
    }
    expect(reads).toBe(1);
  });

  it('marks the meta as not savable from Controls, and keeps it for the module', async () => {
    const meta = { input: { parameters: { layout: 'centered', controls: { expanded: true } } } };
    const result = storyComponents(meta, 'key-1');
    expect(result).toEqual(components);
    expect(meta.input.parameters).toEqual({
      layout: 'centered',
      controls: { expanded: true, disableSaveFromUI: true },
    });
    expect(metaOf('key-1')).toBe(meta);
    expect(() => metaOf('unknown', 'Y.stories.vue')).toThrow(/Y\.stories\.vue was not created/);
  });

  it('never calls the slots of <Story>', async () => {
    const slot = vi.fn<() => string>(() => 'content');
    const Stories = storiesComponent(({ Story }) => [h(Story, { name: 'A' }, { default: slot })]);
    await readStories(Stories, {
      stories: [resolved('A', { render: 'slots', slots: ['default'] })],
    });
    expect(slot).not.toHaveBeenCalled();
  });

  it('waits for the preview setup functions, async ones too, before it reads', async () => {
    const provided = Symbol('provided');
    (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<unknown> }).PLUGINS_SETUP_FUNCTIONS = new Set([
      async (app: App) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        app.provide(provided, 'from setup');
      },
    ]);
    const Stories = defineComponent({
      setup() {
        const title = inject(provided, 'missing');
        return () => h(components.Story, { name: 'A', args: { title } });
      },
    });
    const stories = await readStories(Stories, { stories: [resolved('A')] });
    expect(stories.A).toMatchObject({ args: { title: 'from setup' } });
  });

  it('keeps its own error handler after the setup functions', async () => {
    (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<unknown> }).PLUGINS_SETUP_FUNCTIONS = new Set([
      (app: App) => {
        app.config.errorHandler = () => {};
      },
    ]);
    const Stories = defineComponent({
      setup() {
        return () => {
          throw new Error('render failed');
        };
      },
    });
    const error = await readStories(Stories, { stories: [resolved('A')] }).catch(
      (caught: unknown) => caught
    );
    expect(error).toBeInstanceOf(VueCsfExtractionError);
    expect(((error as Error).cause as Error).message).toBe('render failed');
  });

  describe('what the setup functions get', () => {
    /** Reads a story with one setup function. */
    async function readWith(fn: SetupFunction, info: Partial<StaticInfo>, meta?: StoriesMeta) {
      (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<unknown> }).PLUGINS_SETUP_FUNCTIONS = new Set([
        fn,
      ]);
      const Stories = storiesComponent(({ Story }) => h(Story, { name: 'A' }));
      await readStories(Stories, { stories: [resolved('A')], ...info }, meta);
    }
    const importPath = './src/Card.stories.vue';

    it('is the import path and the parameters of the file, the meta winning over the preview', async () => {
      const composed = {
        parameters: { layout: 'centered', nuxt: { route: '/', runtimeConfig: { a: 1 } } },
      };
      const input = { parameters: { layout: 'padded', nuxt: { route: '/about' } } };
      const seen: unknown[] = [];
      await readWith(
        (_app, _storyContext, readInfo?: StoriesReadInfo) => seen.push(readInfo),
        { importPath },
        { input, preview: { composed } }
      );
      expect(seen).toEqual([
        {
          fileName: importPath,
          parameters: {
            fileName: importPath,
            layout: 'padded',
            nuxt: { route: '/about', runtimeConfig: { a: 1 } },
          },
        },
      ]);
      // The parameters of the preview are shared with the other files.
      expect(composed.parameters.nuxt.route).toBe('/');
    });

    it('has the `parameters.fileName` a story would have', async () => {
      const seen: unknown[] = [];
      const read = (meta: StoriesMeta) =>
        readWith(
          (_app, _storyContext, readInfo?: StoriesReadInfo) =>
            seen.push(readInfo?.parameters.fileName),
          { importPath },
          meta
        );
      await read({ input: {}, preview: { composed: { parameters: { fileName: './preview' } } } });
      await read({ input: { parameters: { fileName: './meta' } } });
      expect(seen).toEqual([importPath, './meta']);
    });

    it('only has the import path when the module has no meta', async () => {
      const seen: unknown[] = [];
      await readWith((_app, _storyContext, readInfo?: StoriesReadInfo) => seen.push(readInfo), {
        importPath,
      });
      expect(seen).toEqual([{ fileName: importPath, parameters: { fileName: importPath } }]);
    });

    it('leaves the story context, and so its canvas, undefined', async () => {
      const seen: unknown[] = [];
      await readWith(
        (_app, storyContext) => seen.push(storyContext, storyContext?.canvasElement),
        { importPath },
        { input: { parameters: { layout: 'padded' } } }
      );
      expect(seen).toEqual([undefined, undefined]);
    });
  });

  it('explains a setup function that fails without a story context', async () => {
    (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<unknown> }).PLUGINS_SETUP_FUNCTIONS = new Set([
      (_app: App, context: { globals: unknown }) => context.globals,
    ]);
    const Stories = storiesComponent(() => null);
    await expect(readStories(Stories, { stories: [resolved('A')] })).rejects.toThrow(
      /the story context, is `undefined` then/
    );
  });
});

describe('rendering', () => {
  const extractOne = (
    render: Parameters<typeof storiesComponent>[0],
    stories: StaticStory[],
    info = {}
  ) => {
    const component = storiesComponent(render);
    return readStories(component, { stories, ...info });
  };

  it('renders only the active story, with reactive args', async () => {
    const stories = await extractOne(
      ({ Story }) => [h(Story, { name: 'A' }), h(Story, { name: 'B' })],
      [resolved('A'), resolved('B')]
    );
    const { element, args } = await renderStory(stories.B!, { args: { title: 'one' } });
    expect(element.querySelectorAll('section')).toHaveLength(1);
    expect(text(element.querySelector('h2')!)).toBe('one');
    args.title = 'two';
    await nextTick();
    expect(text(element.querySelector('h2')!)).toBe('two');
  });

  it('follows the precedence #template > forwarded slots > <Template> > component with its slot args', async () => {
    const Stories = (render: (Story: Component) => VNodeChild[]) =>
      storiesComponent(({ Story, Template }) => [
        ...render(Story),
        h(Template, null, {
          default: ({ args }: Annotations) =>
            h('p', `template ${(args as { title: string }).title}`),
        }),
      ]);
    const story = async (render: (Story: Component) => VNodeChild[], rest: Partial<StaticStory>) =>
      (await readStories(Stories(render), { stories: [resolved('A', rest)] })).A!;

    const withTemplateSlot = await story(
      (S) => [
        h(
          S,
          { name: 'A' },
          {
            template: ({ args }: Annotations) => h('i', `own ${(args as { title: string }).title}`),
            default: () => 'ignored',
          }
        ),
      ],
      { render: 'template' }
    );
    expect(text((await renderStory(withTemplateSlot, { args: { title: 'T' } })).element)).toBe(
      'own T'
    );

    const forwarded = await story((S) => [h(S, { name: 'A' }, { default: () => 'forwarded' })], {
      render: 'slots',
      slots: ['default'],
    });
    const rendered = await renderStory(forwarded, {
      args: { title: 'T', default: 'slot arg' },
    });
    expect(text(rendered.element.querySelector('main')!)).toBe('forwarded');

    const bare = await story((S) => [h(S, { name: 'A' })], { render: 'fileTemplate' });
    const withSlotArg = await renderStory(bare, {
      args: { title: 'T', default: 'slot arg' },
    });
    expect(text(withSlotArg.element)).toBe('template T');

    const noTemplate = await extractOne(({ Story }) => [h(Story, { name: 'A' })], [resolved('A')]);
    const { element } = await renderStory(noTemplate.A!, {
      args: { title: 'T', default: 'slot arg' },
    });
    expect(text(element.querySelector('h2')!)).toBe('T');
    expect(text(element.querySelector('main')!)).toBe('slot arg');
  });

  it('forwards the slots of <Story> together with the slot args, the slots winning', async () => {
    const stories = await extractOne(
      ({ Story }) => [h(Story, { name: 'A' }, { default: () => 'own default' })],
      [resolved('A', { render: 'slots', slots: ['default'] })]
    );
    const { element } = await renderStory(stories.A!, {
      args: { title: 'T', default: 'arg default', footer: 'arg footer' },
    });
    expect(text(element.querySelector('main')!)).toBe('own default');
    expect(text(element.querySelector('footer')!)).toBe('arg footer');
  });

  it('uses the <Template> for a story that only holds a comment', async () => {
    const stories = await extractOne(
      ({ Story, Template }) => [
        h(Story, { name: 'A' }, { default: () => [createCommentVNode('note')] }),
        h(Template, null, { default: () => h('p', 'shared template') }),
      ],
      [resolved('A', { render: 'fileTemplate' })]
    );
    expect(text((await renderStory(stories.A!, { args: { title: 'T' } })).element)).toBe(
      'shared template'
    );
    // Without a meta component too.
    const rendered = await renderStory(stories.A!, { component: null });
    expect(text(rendered.element)).toBe('shared template');
  });

  it('renders the static markup of an `as-child` story', async () => {
    const stories = await extractOne(
      ({ Story }) => [h(Story, { name: 'A', asChild: true }, { default: () => h('p', 'static') })],
      [resolved('A', { render: 'asChild' })]
    );
    const { element } = await renderStory(stories.A!);
    expect(element.querySelector('section')).toBeNull();
    expect(text(element)).toBe('static');
  });

  it('lets `as-child="false"` switch off an inherited `as-child`', async () => {
    const stories = await extractOne(
      ({ Story }) => [
        h(Story, { name: 'A', asChild: true }, { default: () => 'static' }),
        h(Story, { name: 'B', extend: 'A', asChild: false }),
      ],
      [
        resolved('A', { render: 'asChild' }),
        resolved('B', { chain: ['B', 'A'], content: 'A', render: 'slots', slots: ['default'] }),
      ]
    );
    const { element } = await renderStory(stories.B!, { args: { title: 'T' } });
    expect(text(element.querySelector('main')!)).toBe('static');
    expect(text(element.querySelector('h2')!)).toBe('T');
  });

  it('does not mount the meta component while a <Template> later in the file registers', async () => {
    let mounts = 0;
    const Counted = defineComponent({
      setup: () => (onMounted(() => mounts++), () => h('i', 'counted')),
    });
    const Stories = storiesComponent(({ Story, Template }) => [
      h(Story, { name: 'A' }),
      h(Template, null, { default: () => h('p', 'templated') }),
    ]);
    const stories = await readStories(Stories, {
      stories: [resolved('A', { render: 'fileTemplate' })],
    });
    const { element } = await renderStory(stories.A!, { component: Counted });
    expect(text(element)).toBe('templated');
    expect(mounts).toBe(0);
  });

  it('takes the content of a story without slots from the story it extends', async () => {
    const stories = await extractOne(
      ({ Story }) => [
        h(
          Story,
          { name: 'A' },
          { template: ({ args }: Annotations) => h('p', `A ${(args as { title: string }).title}`) }
        ),
        h(Story, { name: 'B', extend: 'A' }),
        h(Story, { name: 'C', extend: 'B' }, { default: () => 'C content' }),
      ],
      [
        resolved('A', { render: 'template' }),
        resolved('B', { chain: ['B', 'A'], content: 'A', render: 'template' }),
        resolved('C', { chain: ['C', 'B', 'A'], render: 'slots', slots: ['default'] }),
      ]
    );
    expect(text((await renderStory(stories.B!, { args: { title: 'from B' } })).element)).toBe(
      'A from B'
    );
    expect(
      text((await renderStory(stories.C!, { args: { title: 'T' } })).element.querySelector('main')!)
    ).toBe('C content');
  });

  it('renders the default slot alone without a meta component, and a named slot not at all', async () => {
    const both = { default: () => h('p', 'body'), footer: () => 'footer' };
    const stories = await extractOne(
      ({ Story }) => [
        h(Story, { name: 'A' }, both),
        h(Story, { name: 'B' }, { footer: () => 'footer' }),
      ],
      [
        resolved('A', { render: 'slots', slots: ['default', 'footer'] }),
        resolved('B', { render: 'slots', slots: ['footer'] }),
      ]
    );
    const a = await renderStory(stories.A!, { component: null });
    expect(a.element.querySelector('p')?.outerHTML).toBe('<p>body</p>');
    expect(text(a.element)).toBe('body');
    const b = await renderStory(stories.B!, { component: null });
    expect(text(b.element)).toBe('');
  });

  it('renders the <Template> for a named slot without a meta component', async () => {
    const stories = await extractOne(
      ({ Story, Template }) => [
        h(Story, { name: 'A' }, { footer: () => 'footer' }),
        h(Template, null, { default: () => h('p', 'shared template') }),
      ],
      [resolved('A', { render: 'slots', slots: ['footer'] })]
    );
    const { element } = await renderStory(stories.A!, { component: null });
    expect(text(element)).toBe('shared template');
  });

  it('renders an empty <Template> as nothing, not as the meta component', async () => {
    const stories = await extractOne(
      ({ Story, Template }) => [h(Story, { name: 'A' }), h(Template)],
      [resolved('A', { render: 'fileTemplate' })]
    );
    const { element } = await renderStory(stories.A!, { args: { title: 'T' } });
    expect(text(element)).toBe('');
    expect(element.querySelector('section')).toBeNull();
  });

  it('renders the meta component for a slot written but not given, even with a <Template>', async () => {
    const stories = await extractOne(
      // What Vue compiles `<template v-if="no" #footer>` to, when `no` is false.
      ({ Story, Template }) => [
        h(Story, { name: 'A' }, {}),
        h(Template, null, { default: () => h('p', 'shared template') }),
      ],
      [resolved('A', { render: 'slots', slots: ['footer'] })]
    );
    const { element } = await renderStory(stories.A!, { args: { title: 'T', footer: 'arg' } });
    expect(text(element.querySelector('h2')!)).toBe('T');
    expect(text(element.querySelector('footer')!)).toBe('arg');
  });
});

describe('play', () => {
  it('runs the play function of the instance on screen, also along `extend`', async () => {
    const seen: number[] = [];
    let instances = 0;
    const Stories = storiesComponent(({ Story }) => {
      const instance = ++instances;
      return [
        h(Story, { name: 'A', play: () => seen.push(instance) }),
        h(Story, { name: 'B', extend: 'A' }),
      ];
    });
    const stories = await readStories(Stories, {
      stories: [resolved('A'), resolved('B', { chain: ['B', 'A'] })],
    });
    // Instance 1 is the read mount. Rendering mounts instance 2 for story A.
    const a = await renderStory(stories.A!);
    await (stories.A!.play as PlayFunction)(a.context);
    // Story B has no play of its own: it runs A's, from its own instance (3).
    const b = await renderStory(stories.B!);
    await (stories.B!.play as PlayFunction)(b.context);
    expect(seen).toEqual([2, 3]);
  });

  it('runs the play function of the story extended when the story sets `play` to `undefined`', async () => {
    const seen: number[] = [];
    let instances = 0;
    const Stories = storiesComponent(({ Story }) => {
      const instance = ++instances;
      return [
        h(Story, { name: 'A', play: () => seen.push(instance) }),
        h(Story, { name: 'B', extend: 'A', play: undefined }),
      ];
    });
    const stories = await readStories(Stories, {
      stories: [resolved('A'), resolved('B', { chain: ['B', 'A'] })],
    });
    const b = await renderStory(stories.B!);
    await (stories.B!.play as PlayFunction)(b.context);
    // Instance 1 is the read mount; B's canvas is instance 2.
    expect(seen).toEqual([2]);
  });

  it('gives each canvas of a story its own play function', async () => {
    const seen: number[] = [];
    let instances = 0;
    const Stories = storiesComponent(({ Story }) => {
      const instance = ++instances;
      return [h(Story, { name: 'A', play: () => seen.push(instance) })];
    });
    const stories = await readStories(Stories, {
      stories: [resolved('A')],
    });
    const play = stories.A!.play as PlayFunction;
    const first = await renderStory(stories.A!);
    const second = await renderStory(stories.A!);
    await play(first.context);
    await play(second.context);
    // Unmounting one canvas leaves the play function of the other.
    second.app.unmount();
    apps.splice(apps.indexOf(second.app), 1);
    await play(first.context);
    expect(seen).toEqual([2, 3, 2]);
  });

  it('runs the play function the story has when it is called', async () => {
    const seen: string[] = [];
    const ready = ref(false);
    const Stories = storiesComponent(({ Story }) => [
      h(Story, {
        name: 'A',
        play: ready.value ? () => seen.push('ready') : () => seen.push('waiting'),
      }),
    ]);
    const stories = await readStories(Stories, {
      stories: [resolved('A')],
    });
    const { context } = await renderStory(stories.A!);
    ready.value = true;
    await nextTick();
    await (stories.A!.play as PlayFunction)(context);
    expect(seen).toEqual(['ready']);
  });

  it("leaves the meta's play function to core when no story of the chain has one", async () => {
    const Stories = storiesComponent(({ Story }) => [
      h(Story, { name: 'A' }),
      h(Story, { name: 'B', extend: 'A' }),
    ]);
    const stories = await readStories(Stories, {
      stories: [resolved('A'), resolved('B', { chain: ['B', 'A'] })],
    });
    expect(stories.A).not.toHaveProperty('play');
    expect(stories.B).not.toHaveProperty('play');
  });

  it('does not take `mount` from core, and says so when the play function calls it', async () => {
    const play = async ({ mount }: { mount: () => Promise<unknown> }) => mount();
    const Stories = storiesComponent(({ Story }) => [h(Story, { name: 'A', play })]);
    const stories = await readStories(Stories, {
      stories: [resolved('A')],
    });
    // Core reads the parameters of the play function to know whether it mounts the story itself.
    expect(String(stories.A!.play)).not.toMatch(/^[^)]*\bmount\b/);
    const { context } = await renderStory(stories.A!);
    await expect((stories.A!.play as PlayFunction)(context)).rejects.toThrow(
      /cannot call `mount`.*Use `beforeEach`/
    );
  });
});

describe('live args', () => {
  let updates: { storyId: string; updatedArgs: Annotations }[];
  beforeEach(() => {
    const channel = new Channel({});
    addons.setChannel(channel);
    updates = [];
    channel.on(UPDATE_STORY_ARGS, (payload) => updates.push(payload));
  });

  /** A counter story: `count` and an inline `onClick` in its args, `count` in its content. */
  const counterStories = (play?: PlayFunction) => {
    const Stories = defineComponent({
      setup() {
        const count = ref(0);
        const { Story } = components;
        return () => [
          h(
            Story,
            {
              name: 'A',
              args: { label: 'Clicks', count: count.value, onClick: () => count.value++ },
              play,
            },
            {
              template: ({ args }: Annotations) =>
                h(
                  'button',
                  { onClick: (args as { onClick: () => void }).onClick },
                  `${(args as { label: string }).label}: ${(args as { count: number }).count}`
                ),
            }
          ),
          h(Story, { name: 'B', extend: 'A', args: { label: 'B' } }),
        ];
      },
    });
    return readStories(Stories, {
      stories: [
        resolved('A', { render: 'template' }),
        resolved('B', { chain: ['B', 'A'], content: 'A', render: 'template' }),
      ],
    });
  };
  /** Renders a story with the args Storybook has for it: the ones of the read mount. */
  const render = (story: Annotations) =>
    renderStory(story, { args: story.args as Annotations, initialArgs: story.args as Annotations });
  const click = async (button: HTMLButtonElement) => {
    button.click();
    await nextTick();
    await nextTick();
  };

  it('calls the callback of the canvas, and tells Storybook the data it changed, never the callback', async () => {
    const stories = await counterStories();
    const rendered = await render(stories.A!);
    const button = rendered.element.querySelector('button')!;
    expect(text(button)).toBe('Clicks: 0');
    expect(updates).toEqual([]);

    await click(button);
    expect(text(button)).toBe('Clicks: 1');
    await click(button);
    expect(text(button)).toBe('Clicks: 2');
    expect(updates).toEqual([
      { storyId: rendered.context.id, updatedArgs: { count: 1 } },
      { storyId: rendered.context.id, updatedArgs: { count: 2 } },
    ]);
  });

  it('gives each canvas of a story its own callback', async () => {
    const stories = await counterStories();
    const first = (await render(stories.A!)).element.querySelector('button')!;
    const second = (await render(stories.A!)).element.querySelector('button')!;
    await click(first);
    expect([text(first), text(second)]).toEqual(['Clicks: 1', 'Clicks: 0']);
    await click(second);
    await click(second);
    expect([text(first), text(second)]).toEqual(['Clicks: 1', 'Clicks: 2']);
  });

  it('shares the data of a story between its canvases, as Storybook does, not the callbacks', async () => {
    const stories = await counterStories();
    const story = {
      args: stories.A!.args as Annotations,
      initialArgs: stories.A!.args as Annotations,
    };
    const canvases = [
      await renderStory(stories.A!, { ...story, id: 'same' }),
      await renderStory(stories.A!, { ...story, id: 'same' }),
    ];
    // What core does with an update: every canvas of the story gets the args.
    addons.getChannel().on(UPDATE_STORY_ARGS, ({ updatedArgs }) => {
      for (const canvas of canvases) Object.assign(canvas.args, updatedArgs);
    });
    const [first, second] = canvases.map((canvas) => canvas.element.querySelector('button')!);
    await click(first!);
    await nextTick();
    expect([text(first!), text(second!)]).toEqual(['Clicks: 1', 'Clicks: 1']);
    // The second canvas has its own count, which was 0.
    await click(second!);
    await nextTick();
    expect([text(first!), text(second!)]).toEqual(['Clicks: 1', 'Clicks: 1']);
    await click(second!);
    await nextTick();
    expect([text(first!), text(second!)]).toEqual(['Clicks: 2', 'Clicks: 2']);
    expect(updates.map((update) => update.updatedArgs)).toEqual([{ count: 1 }, { count: 2 }]);
  });

  it('tells "Reset controls" from an edit that puts the first value back', async () => {
    const stories = await counterStories();
    const rendered = await render(stories.A!);
    const button = rendered.element.querySelector('button')!;
    const channel = addons.getChannel();
    channel.on(UPDATE_STORY_ARGS, ({ updatedArgs }) => Object.assign(rendered.args, updatedArgs));
    await click(button);
    await nextTick();
    expect(text(button)).toBe('Clicks: 1');

    // An edit in Controls back to the first value stays.
    rendered.args.count = 0;
    await nextTick();
    expect(text(button)).toBe('Clicks: 0');

    // "Reset controls" gives the arg back to the story.
    rendered.args.count = 7;
    await nextTick();
    channel.emit(RESET_STORY_ARGS, { storyId: rendered.context.id });
    rendered.args.count = 0;
    await nextTick();
    await nextTick();
    expect(text(button)).toBe('Clicks: 1');
  });

  it('gives the play function the args of its canvas', async () => {
    const stories = await counterStories(({ args }) => (args as { onClick: () => void }).onClick());
    const rendered = await render(stories.A!);
    await (stories.A!.play as PlayFunction)(rendered.context);
    await nextTick();
    expect(text(rendered.element.querySelector('button')!)).toBe('Clicks: 1');
  });

  it('gives the steps of the play function the args of its canvas too', async () => {
    const stories = await counterStories(async ({ step }) => {
      await (step as (label: string, run: PlayFunction) => Promise<void>)('click', ({ args }) =>
        (args as { onClick: () => void }).onClick()
      );
    });
    const rendered = await render(stories.A!);
    const step = (_label: string, run: PlayFunction) => run(rendered.context);
    await (stories.A!.play as PlayFunction)({ ...rendered.context, step });
    await nextTick();
    expect(text(rendered.element.querySelector('button')!)).toBe('Clicks: 1');
  });

  it('holds the args the play function makes the script change until `afterEach`', async () => {
    let duringPlay: typeof updates = [];
    const stories = await counterStories(async ({ canvasElement }) => {
      const button = (canvasElement as HTMLElement).querySelector('button')!;
      await click(button);
      await click(button);
      duringPlay = [...updates];
    });
    const rendered = await render(stories.A!);
    await (stories.A!.play as PlayFunction)(rendered.context);
    expect(duringPlay).toEqual([]);
    expect(updates).toEqual([]);
    for (const afterEach of stories.A!.afterEach as PlayFunction[])
      await afterEach(rendered.context);
    expect(updates).toEqual([{ storyId: rendered.context.id, updatedArgs: { count: 2 } }]);
  });

  it('keeps holding the args when another render runs `afterEach` during the play function', async () => {
    let duringPlay: typeof updates = [];
    const stories = await counterStories(async (context) => {
      await click((context.canvasElement as HTMLElement).querySelector('button')!);
      for (const afterEach of stories.A!.afterEach as PlayFunction[]) await afterEach(context);
      duringPlay = [...updates];
    });
    const rendered = await render(stories.A!);
    await (stories.A!.play as PlayFunction)(rendered.context);
    expect(duringPlay).toEqual([]);
  });

  it('does not send a held value that Controls changed meanwhile', async () => {
    const stories = await counterStories(async ({ canvasElement }) => {
      await click((canvasElement as HTMLElement).querySelector('button')!);
      rendered.args.count = 7;
      await nextTick();
      await nextTick();
    });
    const rendered = await render(stories.A!);
    await (stories.A!.play as PlayFunction)(rendered.context);
    for (const afterEach of stories.A!.afterEach as PlayFunction[])
      await afterEach(rendered.context);
    expect(updates).toEqual([]);
    expect(text(rendered.element.querySelector('button')!)).toBe('Clicks: 7');
  });

  it('sends the held args when a story whose play function failed finishes', async () => {
    const stories = await counterStories(async ({ canvasElement }) => {
      await click((canvasElement as HTMLElement).querySelector('button')!);
      throw new Error('failed');
    });
    const rendered = await render(stories.A!);
    await expect((stories.A!.play as PlayFunction)(rendered.context)).rejects.toThrow('failed');
    expect(updates).toEqual([]);
    addons.getChannel().emit(STORY_FINISHED, { storyId: rendered.context.id, status: 'error' });
    expect(updates).toEqual([{ storyId: rendered.context.id, updatedArgs: { count: 1 } }]);
  });

  it('shows a value changed in Controls, until the script changes it', async () => {
    const stories = await counterStories();
    const rendered = await render(stories.A!);
    const button = rendered.element.querySelector('button')!;
    rendered.args.count = 5;
    rendered.args.label = 'Edited';
    await nextTick();
    expect(text(button)).toBe('Edited: 5');
    await click(button);
    expect(text(button)).toBe('Edited: 1');
  });

  it('leaves an arg to Storybook when the meta or the story maps it', async () => {
    const Stories = storiesComponent(({ Story }) => [
      h(Story, { name: 'A', args: { title: 'short', size: 'large' } }),
      h(Story, {
        name: 'B',
        extend: 'A',
        argTypes: { size: { mapping: { large: 2 } } },
      }),
    ]);
    const stories = await readStories(
      Stories,
      {
        stories: [resolved('A'), resolved('B', { chain: ['B', 'A'] })],
      },
      { input: { component: Card, argTypes: { title: { mapping: { short: 'Mapped title' } } } } }
    );
    // What core passes to render: the mapped values.
    const { element } = await renderStory(stories.B, {
      args: { title: 'Mapped title', size: 2 },
      initialArgs: { title: 'short', size: 'large' },
    });
    expect(text(element)).toContain('Mapped title');
    expect(updates).toEqual([]);
  });

  it('takes the args of the story a story extends from its canvas too', async () => {
    const stories = await counterStories();
    const rendered = await render({
      ...stories.B!,
      args: { ...(stories.A!.args as object), label: 'B' },
    });
    const button = rendered.element.querySelector('button')!;
    expect(text(button)).toBe('B: 0');
    await click(button);
    expect(text(button)).toBe('B: 1');
  });
});

describe('getSlotArgs', () => {
  it('takes every arg that is not a declared prop or a listener, like the default render', () => {
    const args = { title: 'T', footer: 'F', default: () => 'D', onClick: () => {} };
    const slots = getSlotArgs(args, Card) as Slots;
    expect(Object.keys(slots)).toEqual(['footer', 'default']);
    expect(slots.footer!()).toBe('F');
    expect(slots.default!()).toBe('D');
    expect(getSlotArgs({ a: 1 }, undefined)).toHaveProperty('a');
  });
});
