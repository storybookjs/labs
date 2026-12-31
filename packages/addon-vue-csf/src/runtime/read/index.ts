import type { Component } from 'vue';

import type { Annotations, MetaLike, StaticInfo } from '../types.ts';
import { storyAnnotations } from './annotations.ts';
import { mountStories } from './mount.ts';

/** Story annotations of each stories component, by export name. */
const reads = new WeakMap<Component, Promise<Record<string, Annotations>>>();

export function readStories(
  component: Component,
  info: StaticInfo,
  meta?: MetaLike
): Promise<Record<string, Annotations>> {
  let read = reads.get(component);
  if (!read) {
    read = mountStories(component, info, meta).then((registry) =>
      storyAnnotations(registry, component, info, meta)
    );
    reads.set(component, read);
  }
  return read;
}
