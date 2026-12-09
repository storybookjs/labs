import type { Component } from 'vue';

import type { Annotations, StaticInfo } from '../types.ts';
import { storyAnnotations } from './annotations.ts';
import { mountStories } from './mount.ts';

/** The read mount of each stories component. A hot update makes a new component, so a new read. */
const reads = new WeakMap<Component, Promise<Record<string, Annotations>>>();

/**
 * The annotations of each story of a stories component, by export name: its args and other props
 * read from its `<Story>`, its `render` and its `play`. The component is mounted once off screen
 * to read them (the read mount).
 */
export function readStories(
  component: Component,
  info: StaticInfo
): Promise<Record<string, Annotations>> {
  let read = reads.get(component);
  if (!read) {
    read = mountStories(component, info).then((registry) =>
      storyAnnotations(registry, component, info)
    );
    reads.set(component, read);
  }
  return read;
}
