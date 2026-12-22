import { type Component, h } from 'vue';

import { VueCsfExtractionError } from '../errors.ts';
import { StoryContainer } from '../render/components/story-container.ts';
import type {
  Annotations,
  MetaLike,
  PlayFunctionLike,
  StaticInfo,
  StoryContextLike,
} from '../types.ts';
import { playOnCanvas, sendHeldArgs } from './play.ts';
import type { Registry } from './registry.ts';

type ArgTypes = Record<string, Annotations | undefined>;

export function storyAnnotations(
  registry: Registry,
  component: Component,
  info: StaticInfo,
  meta?: MetaLike
): Record<string, Annotations> {
  const metaArgs = (meta?.input?.args ?? {}) as Record<string, unknown>;
  const propsOf = (exportName: string): Annotations => {
    const registered = registry.stories.get(exportName);
    return { ...camelizeKeys(registered?.attrs ?? {}), ...registered?.props };
  };

  const stories: Record<string, Annotations> = {};
  for (const story of info.stories) {
    const registered = registry.stories.get(story.exportName);
    if (!registered) {
      throw new VueCsfExtractionError(
        info.filename,
        new Error(`<Story> "${story.exportName}" was not rendered while the stories were read`)
      );
    }
    const { chain } = story;
    // Read at run time: `:play` can be `undefined`, and then the story extended gives its own.
    const playStory = chain.find((link) => registry.stories.get(link)?.props.play);
    const readKeys = chain.flatMap((link) =>
      Object.keys((registry.stories.get(link)?.props.args as Annotations) ?? {})
    );
    const argTypes = mergeArgTypes([
      meta?.preview?.composed?.argTypes ?? meta?.preview?.input?.argTypes,
      meta?.input?.argTypes,
      ...[...chain].reverse().map((link) => propsOf(link).argTypes),
    ]);

    const {
      name: _name,
      exportName: _exportName,
      extend: _extend,
      tags: _tags,
      asChild: _asChild,
      ...props
    } = registered.props;
    const annotations: Annotations = { ...camelizeKeys(registered.attrs) };
    for (const [key, value] of Object.entries(props)) {
      if (value !== undefined) annotations[key] = value;
    }

    annotations.render = (args: Record<string, unknown>, context: StoryContextLike) => () =>
      h(StoryContainer, {
        component,
        exportName: story.exportName,
        contentExportName: story.content,
        playExportName: playStory,
        render: story.render,
        forwardedSlots: story.slots,
        chain,
        readKeys,
        metaArgs,
        argTypes,
        args,
        context,
      });

    if (playStory) {
      annotations.play = playOnCanvas(
        registry.stories.get(playStory)!.props.play as PlayFunctionLike
      );
      // Core runs the `afterEach` of a story last to first: this one runs after the user's.
      annotations.afterEach = [sendHeldArgs, ...[annotations.afterEach ?? []].flat()];
    }
    stories[story.exportName] = annotations;
  }
  return stories;
}

function camelizeKeys(record: Annotations): Annotations {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
      value,
    ])
  );
}

/** Merges arg types field by field: the last source to set a field wins. */
function mergeArgTypes(sources: unknown[]): ArgTypes {
  const merged: ArgTypes = {};
  for (const source of sources) {
    for (const [key, argType] of Object.entries((source ?? {}) as ArgTypes)) {
      merged[key] = { ...merged[key], ...argType };
    }
  }
  return merged;
}
