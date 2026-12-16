/** Moves the meta call, before `@vitejs/plugin-vue` compiles the file. */
export const META_PLUGIN_NAME = 'storybook:vue-csf:meta';
/** Resolves the runtime and serves the preview proxy modules. */
export const MODULES_PLUGIN_NAME = 'storybook:vue-csf:modules';
/** Turns each compiled stories module into a CSF factories module. */
export const CSF_PLUGIN_NAME = 'storybook:vue-csf';
/** Compiles the `template` strings of stories and decorators when Vue's runtime compiler is off. */
export const TEMPLATES_PLUGIN_NAME = 'storybook:vue-csf:templates';
