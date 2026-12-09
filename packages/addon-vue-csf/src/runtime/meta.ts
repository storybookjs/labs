import { Story } from './render/components/story.ts';
import { Template } from './render/components/template.ts';
import type { Annotations, MetaLike } from './types.ts';

const metas = new Map<string, MetaLike>();

/**
 * Called by the compiled stories module right after the meta call, at module level: returns
 * `Story` and `Template`, and marks the meta as one Controls cannot save to. `key` identifies the
 * stories file, for {@link metaOf}.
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
 * The meta {@link storyComponents} got for a stories file. Used when the meta call is in another
 * module than the stories (`@vitejs/plugin-vue` compiles a TypeScript script block into its own
 * module in a build).
 */
export function metaOf(key: string, filename?: string): MetaLike {
  const meta = metas.get(key);
  if (!meta) {
    throw new Error(
      `[@storybook/addon-vue-csf] the meta of ${filename ?? 'a stories file'} was not created: the addon's Vite plugin did not move its \`preview.meta()\` call to the module.`
    );
  }
  return meta;
}
