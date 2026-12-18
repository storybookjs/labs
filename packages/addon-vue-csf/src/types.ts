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

/** Props that every `<Story>` accepts, whatever the args of its component. */
interface StoryIdentityProps {
  /**
   * Name of the story in the sidebar. The export name is derived from it unless `export-name` is set.
   *
   * @example
   * ```vue
   * <Story name="With icon" /> <!-- exported as `WithIcon` -->
   * ```
   */
  name?: string;
  /** Export name of the story, which `extend` refers to. Derived from `name` when omitted. */
  exportName?: string;
  /** Tags of the story. Must be an array of string literals. */
  tags?: string[];
}

/** Story annotations that a `<Story>` accepts as props, except `render`, `tags` and the names. */
type AnnotationProps<T extends VueTypes, TArgs> = Omit<
  StoryAnnotations<T, T['args'], TArgs>,
  'render' | 'tags' | 'name' | 'storyName'
>;

/**
 * Props of `<Story>`. A story must set the required args the meta does not, unless it has `extend` or `as-child`.
 *
 * @example
 * ```vue
 * <Story name="Primary" :args="{ label: 'Button' }" />
 * <Story name="Large" extend="Primary" :args="{ size: 'large' }" />
 * <Story name="Static" as-child><button>Button</button></Story>
 * ```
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

/**
 * Props of the `#template` slot of `<Story>` and the default slot of `<Template>`.
 *
 * @example
 * ```vue
 * <Story name="Primary">
 *   <template #template="{ args }">
 *     <Button v-bind="args" />
 *   </template>
 * </Story>
 * ```
 */
export interface TemplateSlotProps<T extends VueTypes> {
  /** Args the story is rendered with. */
  args: T['args'];
  /** Storybook context of the rendered story. */
  context: CoreStoryContext<T, T['args']>;
}

type OmitIndexSignature<T> = {
  [K in keyof T as {} extends Record<K, unknown> ? never : K]: T[K];
};

/** Named slots declared by a component, without Vue's `[name: string]` index signature. */
export type ComponentSlotsOf<C> = OmitIndexSignature<
  C extends new (...args: never[]) => { $slots: infer S }
    ? NonNullable<S>
    : C extends (props: never, context: { slots: infer S }) => unknown
      ? NonNullable<S>
      : {}
>;

/** Slots of a `<Story>` whose component has no known slots: any slot name is accepted. */
interface LooseStorySlots<T extends VueTypes> {
  template?: (props: TemplateSlotProps<T>) => VNodeChild;
  // Unknown slot names and props: nothing to check them against.
  // oxlint-disable-next-line typescript/no-explicit-any
  [slot: string]: ((props: any) => VNodeChild) | undefined;
}

/**
 * Slots of `<Story>`: `#template`, plus the slots of the meta's `component`, forwarded to it. Any slot is accepted when the component declares no named slots.
 *
 * @example
 * ```vue
 * <Story name="With footer">
 *   <template #footer>Footer content</template>
 * </Story>
 * ```
 */
export type StorySlots<T extends VueTypes, C = unknown> = [keyof ComponentSlotsOf<C>] extends [
  never,
]
  ? LooseStorySlots<T>
  : { template?: (props: TemplateSlotProps<T>) => VNodeChild } & {
      [K in keyof ComponentSlotsOf<C> as K extends 'template' ? never : K]?: ComponentSlotsOf<C>[K];
    };

/** Type of the `Story` component returned by `preview.meta()`, in the shape Volar expects. */
export type StoryComponent<
  T extends VueTypes,
  TMetaArgKeys extends PropertyKey = never,
  C = unknown,
> = new (...args: never[]) => {
  $props: StoryProps<T, TMetaArgKeys>;
  $slots: StorySlots<T, C>;
  /** Type-only: holds the meta's types for {@link Args} and {@link StoryContext}. */
  readonly $vueCsfTypes?: T;
};

/** Type of the `Template` component returned by `preview.meta()`. */
export type TemplateComponent<T extends VueTypes> = new (...args: never[]) => {
  $props: Record<string, never>;
  $slots: { default?(props: TemplateSlotProps<T>): VNodeChild };
};

/**
 * Args of the stories declared with a given `Story` component.
 *
 * @example
 * ```ts
 * const { Story } = preview.meta({ component: Button });
 * const onClick = (args: Args<typeof Story>) => console.log(args.label);
 * ```
 */
export type Args<TStory> = TStory extends new (...args: never[]) => { $vueCsfTypes?: infer T }
  ? T extends VueTypes
    ? T['args']
    : never
  : never;

/**
 * Story context of the stories declared with a given `Story` component.
 *
 * @example
 * ```ts
 * const { Story } = preview.meta({ component: Button });
 * const play = async ({ args }: StoryContext<typeof Story>) => {};
 * ```
 */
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

/** Return type of `preview.meta({ component })`, with `Story` typed from `component`. */
export type VueCsfMeta<T extends VueTypes, TMetaArgKeys extends PropertyKey, C> = Omit<
  VueMeta<T, TMetaArgKeys>,
  'Story'
> & {
  /** Declares a story in a `.stories.vue` file. */
  Story: StoryComponent<T, TMetaArgKeys, C>;
};

declare module '@storybook/vue3' {
  interface VuePreview<T extends AddonTypes> {
    // Declared in this augmentation so it is tried before the original `meta()` overloads. Its `Story` knows the component type `C`, so the slots forwarded to the component are checked.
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
    /**
     * Shared template of a `.stories.vue` file, for the stories without a `#template` slot.
     *
     * @example
     * ```vue
     * <Template v-slot="{ args }">
     *   <Button v-bind="args" />
     * </Template>
     * ```
     */
    Template: TemplateComponent<T>;
  }
}
