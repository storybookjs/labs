import type {
  AddonTypes,
  Args as CoreArgs,
  ArgsStoryFn,
  DecoratorFunction,
  MetaInput,
  MetaTypes,
  StoryAnnotations,
  StoryArgs,
  StoryContext as CoreStoryContext,
  WithRenderArgs,
} from 'storybook/internal/csf';
import type { ComponentPropsAndSlots, VueMeta, VueTypes } from '@storybook/vue3';
import type { VNodeChild } from 'vue';

/** The props every `<Story>` takes, whatever its args. */
interface StoryIdentityProps {
  /** Display name; the export name is derived from it unless `export-name` is set. */
  name?: string;
  exportName?: string;
  /** Static tags of the story. */
  tags?: string[];
}

/** Story annotations a `<Story>` takes as props (`render`, `tags` and the names are handled apart). */
type AnnotationProps<T extends VueTypes, TArgs> = Omit<
  StoryAnnotations<T, T['args'], TArgs>,
  'render' | 'tags' | 'name' | 'storyName'
>;

/**
 * Props of `<Story>`. A story that extends another one or renders static markup (`as-child`) does
 * not have to provide the args the meta left out; any other story does.
 */
export type StoryProps<T extends VueTypes, TMetaArgKeys extends PropertyKey> = StoryIdentityProps &
  (
    | ({ extend: string; asChild?: boolean } & AnnotationProps<T, Partial<T['args']>>)
    | ({ asChild: true; extend?: undefined } & AnnotationProps<T, Partial<T['args']>>)
    | ({ extend?: undefined; asChild?: false } & AnnotationProps<
        T,
        StoryArgs<T['args'], TMetaArgKeys>
      >)
  );

/** Props of the `#template` slot of `<Story>` and of the default slot of `<Template>`. */
export interface TemplateSlotProps<T extends VueTypes> {
  args: T['args'];
  context: CoreStoryContext<T, T['args']>;
}

type OmitIndexSignature<T> = {
  [K in keyof T as {} extends Record<K, unknown> ? never : K]: T[K];
};

/**
 * The named slots a component declares: `$slots` of its instance (or `slots` of a functional
 * component), without Vue's `[name: string]: Slot` index signature.
 */
export type ComponentSlotsOf<C> = OmitIndexSignature<
  C extends new (...args: never[]) => { $slots: infer S }
    ? NonNullable<S>
    : C extends (props: never, context: { slots: infer S }) => unknown
      ? NonNullable<S>
      : {}
>;

/** Slots written on a `<Story>` for a component whose slots are not known. */
interface LooseStorySlots<T extends VueTypes> {
  template?: (props: TemplateSlotProps<T>) => VNodeChild;
  // Unknown slot names and props: nothing to check them against.
  // oxlint-disable-next-line typescript/no-explicit-any
  [slot: string]: ((props: any) => VNodeChild) | undefined;
}

/**
 * Slots of `<Story>`: `#template`, plus the slots of the meta component, which are forwarded to it
 * with their names and props checked. When no slot of the component is known (no `component` in
 * the meta, or a component typed without named slots), any slot is accepted.
 */
export type StorySlots<T extends VueTypes, C = unknown> = [keyof ComponentSlotsOf<C>] extends [
  never,
]
  ? LooseStorySlots<T>
  : { template?: (props: TemplateSlotProps<T>) => VNodeChild } & {
      [K in keyof ComponentSlotsOf<C> as K extends 'template' ? never : K]?: ComponentSlotsOf<C>[K];
    };

/** The type of `Story` taken from `preview.meta()`, as Volar reads a component. */
export type StoryComponent<
  T extends VueTypes,
  TMetaArgKeys extends PropertyKey = never,
  C = unknown,
> = new (...args: never[]) => {
  $props: StoryProps<T, TMetaArgKeys>;
  $slots: StorySlots<T, C>;
  /** Carries the meta's types for {@link Args} and {@link StoryContext}; not set at runtime. */
  readonly $vueCsfTypes?: T;
};

/** The type of `Template` taken from `preview.meta()`. */
export type TemplateComponent<T extends VueTypes> = new (...args: never[]) => {
  $props: Record<string, never>;
  $slots: { default?(props: TemplateSlotProps<T>): VNodeChild };
};

/** The args of the stories of a `Story` component: `Args<typeof Story>`. */
export type Args<TStory> = TStory extends new (...args: never[]) => { $vueCsfTypes?: infer T }
  ? T extends VueTypes
    ? T['args']
    : never
  : never;

/** The story context of the stories of a `Story` component: `StoryContext<typeof Story>`. */
export type StoryContext<TStory> = TStory extends new (...args: never[]) => {
  $vueCsfTypes?: infer T;
}
  ? T extends VueTypes
    ? CoreStoryContext<T, T['args']>
    : never
  : never;

type InferComponentArgs<C> = [keyof ComponentPropsAndSlots<C>] extends [never]
  ? CoreArgs
  : ComponentPropsAndSlots<C>;

/** `preview.meta({ component })` with `Story` typed from the component, its slots included. */
export type VueCsfMeta<T extends VueTypes, TMetaArgKeys extends PropertyKey, C> = Omit<
  VueMeta<T, TMetaArgKeys>,
  'Story'
> & {
  /** Declares a story in a `.stories.vue` file. */
  Story: StoryComponent<T, TMetaArgKeys, C>;
};

declare module '@storybook/vue3' {
  interface VuePreview<T extends AddonTypes> {
    // The first `meta()` overload of `VuePreview`, returning a meta whose `Story` knows `C`, so the
    // slots forwarded to the component are checked. Declared here so it is tried first.
    meta<
      C,
      // As in `@storybook/vue3`.
      // oxlint-disable-next-line typescript/no-explicit-any
      Decorators extends DecoratorFunction<VueTypes & T, any>,
      TRenderArgs = unknown,
      TMetaArgKeys extends PropertyKey = never,
    >(
      meta: {
        component: C;
        render?: ArgsStoryFn<VueTypes & T, InferComponentArgs<C> & TRenderArgs & T['args']>;
      } & MetaInput<
        VueTypes & T,
        WithRenderArgs<InferComponentArgs<C>, TRenderArgs>,
        Decorators,
        TMetaArgKeys
      >
    ): VueCsfMeta<
      MetaTypes<
        VueTypes & T,
        WithRenderArgs<InferComponentArgs<C>, TRenderArgs>,
        Decorators,
        TMetaArgKeys
      >,
      TMetaArgKeys,
      C
    >;
  }

  interface VueMeta<T extends VueTypes, TMetaArgKeys extends PropertyKey = never> {
    /** Declares a story in a `.stories.vue` file. */
    Story: StoryComponent<T, TMetaArgKeys>;
    /** The template of every story in a `.stories.vue` file without a `#template` of its own. */
    Template: TemplateComponent<T>;
  }
}
