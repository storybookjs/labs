import { AddonVueCsfError } from '../shared/errors.ts';
import { Story } from './render/components/story.ts';
import { Template } from './render/components/template.ts';
import type { Annotations, MetaLike } from './types.ts';

const metas = new Map<string, MetaLike>();

/**
 * Returns the `Story` and `Template` components of a stories file, and stores the meta under `key` for {@link metaOf}.
 */
export function storyComponents(
  meta: MetaLike,
  key?: string
): { Story: typeof Story; Template: typeof Template } {
  if (meta.input) {
    const parameters = (meta.input.parameters ?? {}) as Annotations;
    // Controls can't save to a `.stories.vue` file.
    meta.input.parameters = {
      ...parameters,
      controls: { ...(parameters.controls as Annotations), disableSaveFromUI: true },
    };
  }
  if (key !== undefined) metas.set(key, meta);
  return { Story, Template };
}

/**
 * Returns the meta that {@link storyComponents} stored under `key`.
 *
 * @throws When no meta was stored under `key`.
 */
export function metaOf(key: string, filename?: string): MetaLike {
  const meta = metas.get(key);
  if (!meta) {
    throw new AddonVueCsfError(
      `the meta of ${filename ?? 'a stories file'} was not created: the addon's Vite plugin did not move its \`preview.meta()\` call to the module.`
    );
  }
  return meta;
}
