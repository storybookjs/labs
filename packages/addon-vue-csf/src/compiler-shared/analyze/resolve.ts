import type { RenderKind, StaticStory } from '../../shared/static-story.ts';
import type { VueCsfAnalysis } from './index.ts';
import { parentsOf } from './stories.ts';

/** Resolve what each story renders, in template order. */
export function resolveStories(
  analysis: Pick<VueCsfAnalysis, 'stories' | 'hasTemplate'>
): StaticStory[] {
  return analysis.stories.map((story) => {
    const chain = [story, ...parentsOf(story, analysis.stories)];
    const content = chain.find((link) => link.slots.length > 0) ?? story;
    const asChild = chain.find((link) => link.asChild !== undefined)?.asChild ?? false;
    const render: RenderKind = content.slots.includes('template')
      ? 'template'
      : asChild
        ? 'asChild'
        : content.slots.length > 0
          ? 'slots'
          : analysis.hasTemplate
            ? 'fileTemplate'
            : 'component';
    return {
      exportName: story.exportName,
      chain: chain.map((link) => link.exportName),
      content: content.exportName,
      render,
      slots: render === 'slots' ? content.slots : [],
    };
  });
}
