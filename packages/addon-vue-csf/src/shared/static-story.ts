/**
 * What a story renders, first match wins:
 * - `template`: the `#template` slot of the content story;
 * - `asChild`: its default slot, as is;
 * - `slots`: the meta component with its slots;
 * - `fileTemplate`: the file's `<Template>`;
 * - `component`: the meta component with its slot args.
 */
export type RenderKind = 'template' | 'asChild' | 'slots' | 'fileTemplate' | 'component';

/** What the compiler resolves from a `<Story>` without running the file, for the runtime and docs. */
export interface StaticStory {
  exportName: string;
  /** Export names of the story and the stories it extends, nearest first. */
  chain: string[];
  /** Export name of the story whose `<Story>` content renders: the nearest one with slots. */
  content: string;
  render: RenderKind;
  /** Slots of the content story given to the meta component, with `render: 'slots'`. */
  slots: string[];
}
