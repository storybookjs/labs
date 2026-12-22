---
'@storybook/addon-vue-csf': minor
---

Add the `runtimeCompiler` option of the addon. In `.storybook/main.ts`, `addons: [{ name: '@storybook/addon-vue-csf', options: { runtimeCompiler: false } }]` uses the build of Vue without its template compiler. The string `template` of components returned by `render` functions and `decorators` is then compiled at build time. With it, the option `templateCompilation: { include: [...] }` does the same for every returned component of the files and packages it lists, and `templateCompilation: false` turns it off.
