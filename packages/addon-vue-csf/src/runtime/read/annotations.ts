import { type Component, h } from 'vue';

import { VueCsfExtractionError } from '../errors.ts';
import { StoryContainer } from '../render/components/story-container.ts';
import type {
  Annotations,
  PlayFunctionLike,
  StaticInfo,
  StaticStory,
  StoryContextLike,
} from '../types.ts';
import { playOnCanvas } from './play.ts';
import type { Registry } from './registry.ts';

function camelizeKeys(record: Annotations): Annotations {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [
      key.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase()),
      value,
    ])
  );
}

/**
 * The annotations of each story, by export name: the props read from its `<Story>`, its `render`
 * and its `play`. A story takes its content, its `as-child` and its play function from the
 * nearest story of its `extend` chain that has one.
 */
export function storyAnnotations(
  registry: Registry,
  component: Component,
  info: StaticInfo
): Record<string, Annotations> {
  const byExportName = new Map(info.stories.map((story) => [story.exportName, story]));
  const chainOf = (exportName: string) => {
    const chain: StaticStory[] = [];
    for (
      let story = byExportName.get(exportName);
      story && !chain.includes(story);
      story = story.extend === undefined ? undefined : byExportName.get(story.extend)
    ) {
      chain.push(story);
    }
    return chain;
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
    const chain = chainOf(story.exportName);
    const content = chain.find((link) => link.slots.length > 0) ?? story;
    const playStory = chain.find((link) => registry.stories.get(link.exportName)?.props.play);
    const asChild = chain.find((link) => link.asChild !== undefined)?.asChild ?? false;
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
        contentExportName: content.exportName,
        playExportName: playStory?.exportName,
        asChild,
        contentSlots: content.slots,
        hasTemplate: info.hasTemplate ?? false,
        args,
        context,
      });

    // A story without a play function of its own or in its chain keeps the meta's, which core
    // applies: the meta is module-level code and has no instance to run in.
    if (playStory) {
      annotations.play = playOnCanvas(
        registry.stories.get(playStory.exportName)!.props.play as PlayFunctionLike
      );
    }
    stories[story.exportName] = annotations;
  }
  return stories;
}
