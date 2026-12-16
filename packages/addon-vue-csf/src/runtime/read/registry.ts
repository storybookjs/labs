import type { InjectionKey } from 'vue';

import type { Annotations } from '../types.ts';

/** What each `<Story>` registers in the read mount, by export name. */
export interface Registry {
  stories: Map<string, { props: Annotations; attrs: Annotations }>;
}

export const REGISTRY: InjectionKey<Registry> = Symbol('vue-csf:registry');
