import type { InjectionKey } from 'vue';

import type { Annotations } from '../types.ts';

/** What the `<Story>` components register during the read mount. */
export interface Registry {
  /** Props and attributes of each `<Story>`, by export name. */
  stories: Map<string, { props: Annotations; attrs: Annotations }>;
}

export const REGISTRY: InjectionKey<Registry> = Symbol('vue-csf:registry');
