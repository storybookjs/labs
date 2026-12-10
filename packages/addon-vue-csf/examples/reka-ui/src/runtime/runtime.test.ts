// Unit tests of the runtime of `@storybook/addon-vue-csf` (`internal/runtime`, as built). They need
// a DOM, so they run here, in the example's Vitest browser project, and not with the package's
// unit tests (Node).
import {
  getSlotArgs,
  metaOf,
  readStories,
  type StaticInfo,
  type StaticStory,
  storyComponents,
  VueCsfExtractionError,
} from '@storybook/addon-vue-csf/internal/runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  { args = {} as Annotations, component = Card as Component | undefined } = {}
) {
  const playFunction = annotations.play as PlayFunction | undefined;
  const reactiveArgs = reactive({ ...args });
  const element = document.createElement('div');
  document.body.append(element);
  const context: Annotations = {
    id: `story-${++storyIds}`,
    component,
    playFunction,
    canvasElement: element,
    args: reactiveArgs,
  };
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
      stories: [
        { exportName: 'A', name: 'A', slots: [] },
        { exportName: 'B', name: 'B b', slots: [] },
      ],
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
    const info: StaticInfo = { stories: [{ exportName: 'A', name: 'A', slots: [] }] };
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
    const info = { filename: 'X.stories.vue', stories: [{ exportName: 'A', slots: [] }] };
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
    await readStories(Stories, { stories: [{ exportName: 'A', name: 'A', slots: ['default'] }] });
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
    const stories = await readStories(Stories, { stories: [{ exportName: 'A', slots: [] }] });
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
    const error = await readStories(Stories, { stories: [{ exportName: 'A', slots: [] }] }).catch(
      (caught: unknown) => caught
    );
    expect(error).toBeInstanceOf(VueCsfExtractionError);
    expect(((error as Error).cause as Error).message).toBe('render failed');
  });

  it('explains a setup function that fails without a story context', async () => {
    (globalThis as { PLUGINS_SETUP_FUNCTIONS?: Set<unknown> }).PLUGINS_SETUP_FUNCTIONS = new Set([
      (_app: App, context: { globals: unknown }) => context.globals,
    ]);
    const Stories = storiesComponent(() => null);
    await expect(
      readStories(Stories, { stories: [{ exportName: 'A', slots: [] }] })
    ).rejects.toThrow(/the story context, is `undefined` then/);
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
      [
        { exportName: 'A', name: 'A', slots: [] },
        { exportName: 'B', name: 'B', slots: [] },
      ]
    );
    const { element, args } = await renderStory(stories.B!, { args: { title: 'one' } });
    expect(element.querySelectorAll('section')).toHaveLength(1);
    expect(text(element.querySelector('h2')!)).toBe('one');
    args.title = 'two';
    await nextTick();
    expect(text(element.querySelector('h2')!)).toBe('two');
  });

  it('follows the precedence #template > forwarded slots > slot args > <Template> > component', async () => {
    const Stories = (render: (Story: Component) => VNodeChild[]) =>
      storiesComponent(({ Story, Template }) => [
        ...render(Story),
        h(Template, null, {
          default: ({ args }: Annotations) =>
            h('p', `template ${(args as { title: string }).title}`),
        }),
      ]);
    const info = { hasTemplate: true };
    const story = async (render: (Story: Component) => VNodeChild[], slots: string[]) =>
      (
        await readStories(Stories(render), {
          ...info,
          stories: [{ exportName: 'A', name: 'A', slots }],
        })
      ).A!;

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
      ['template', 'default']
    );
    expect(text((await renderStory(withTemplateSlot, { args: { title: 'T' } })).element)).toBe(
      'own T'
    );

    const forwarded = await story(
      (S) => [h(S, { name: 'A' }, { default: () => 'forwarded' })],
      ['default']
    );
    const rendered = await renderStory(forwarded, {
      args: { title: 'T', default: 'slot arg' },
    });
    expect(text(rendered.element.querySelector('main')!)).toBe('forwarded');

    const bare = await story((S) => [h(S, { name: 'A' })], []);
    const withSlotArg = await renderStory(bare, {
      args: { title: 'T', default: 'slot arg' },
    });
    expect(text(withSlotArg.element.querySelector('main')!)).toBe('slot arg');

    expect(text((await renderStory(bare, { args: { title: 'T' } })).element)).toBe('template T');

    const noTemplate = await extractOne(
      ({ Story }) => [h(Story, { name: 'A' })],
      [{ exportName: 'A', name: 'A', slots: [] }]
    );
    expect(
      text(
        (await renderStory(noTemplate.A!, { args: { title: 'T' } })).element.querySelector('h2')!
      )
    ).toBe('T');
  });

  it('forwards the slots of <Story> together with the slot args, the slots winning', async () => {
    const stories = await extractOne(
      ({ Story }) => [h(Story, { name: 'A' }, { default: () => 'own default' })],
      [{ exportName: 'A', name: 'A', slots: ['default'] }]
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
      [{ exportName: 'A', name: 'A', slots: [] }],
      { hasTemplate: true }
    );
    expect(text((await renderStory(stories.A!, { args: { title: 'T' } })).element)).toBe(
      'shared template'
    );
  });

  it('renders the static markup of an `as-child` story', async () => {
    const stories = await extractOne(
      ({ Story }) => [h(Story, { name: 'A', asChild: true }, { default: () => h('p', 'static') })],
      [{ exportName: 'A', name: 'A', asChild: true, slots: ['default'] }]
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
        { exportName: 'A', name: 'A', asChild: true, slots: ['default'] },
        { exportName: 'B', name: 'B', extend: 'A', asChild: false, slots: [] },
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
      hasTemplate: true,
      stories: [{ exportName: 'A', name: 'A', slots: [] }],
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
        { exportName: 'A', name: 'A', slots: ['template'] },
        { exportName: 'B', name: 'B', extend: 'A', slots: [] },
        { exportName: 'C', name: 'C', extend: 'B', slots: ['default'] },
      ]
    );
    expect(text((await renderStory(stories.B!, { args: { title: 'from B' } })).element)).toBe(
      'A from B'
    );
    expect(
      text((await renderStory(stories.C!, { args: { title: 'T' } })).element.querySelector('main')!)
    ).toBe('C content');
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
      stories: [
        { exportName: 'A', name: 'A', slots: [] },
        { exportName: 'B', name: 'B', extend: 'A', slots: [] },
      ],
    });
    // Instance 1 is the read mount. Rendering mounts instance 2 for story A.
    const a = await renderStory(stories.A!);
    await (stories.A!.play as PlayFunction)(a.context);
    // Story B has no play of its own: it runs A's, from its own instance (3).
    const b = await renderStory(stories.B!);
    await (stories.B!.play as PlayFunction)(b.context);
    expect(seen).toEqual([2, 3]);
  });

  it('gives each canvas of a story its own play function', async () => {
    const seen: number[] = [];
    let instances = 0;
    const Stories = storiesComponent(({ Story }) => {
      const instance = ++instances;
      return [h(Story, { name: 'A', play: () => seen.push(instance) })];
    });
    const stories = await readStories(Stories, {
      stories: [{ exportName: 'A', name: 'A', slots: [] }],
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
      stories: [{ exportName: 'A', name: 'A', slots: [] }],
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
      stories: [
        { exportName: 'A', name: 'A', slots: [] },
        { exportName: 'B', name: 'B', extend: 'A', slots: [] },
      ],
    });
    expect(stories.A).not.toHaveProperty('play');
    expect(stories.B).not.toHaveProperty('play');
  });

  it('does not take `mount` from core, and says so when the play function calls it', async () => {
    const play = async ({ mount }: { mount: () => Promise<unknown> }) => mount();
    const Stories = storiesComponent(({ Story }) => [h(Story, { name: 'A', play })]);
    const stories = await readStories(Stories, {
      stories: [{ exportName: 'A', name: 'A', slots: [] }],
    });
    // Core reads the parameters of the play function to know whether it mounts the story itself.
    expect(String(stories.A!.play)).not.toMatch(/^[^)]*\bmount\b/);
    const { context } = await renderStory(stories.A!);
    await expect((stories.A!.play as PlayFunction)(context)).rejects.toThrow(
      /cannot call `mount`.*Use `beforeEach`/
    );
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
