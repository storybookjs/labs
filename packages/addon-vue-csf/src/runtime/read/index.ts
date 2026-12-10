import type { Component } from 'vue';

import type { Annotations, MetaLike, StaticInfo } from '../types.ts';
import { storyAnnotations } from './annotations.ts';
import { mountStories } from './mount.ts';

/** The read mount of each stories component. A hot update makes a new component, so a new read. */
const reads = new WeakMap<Component, Promise<Record<string, Annotations>>>();

export function readStories(
  component: Component,
  info: StaticInfo,
  meta?: MetaLike
): Promise<Record<string, Annotations>> {
  let read = reads.get(component);
  if (!read) {
    read = mountStories(component, info).then((registry) =>
      storyAnnotations(registry, component, info, meta)
    );
    reads.set(component, read);
  }
  return read;
}
