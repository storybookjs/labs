# @storybook/vite-plugin

## 0.4.2

### Patch Changes

- [#74](https://github.com/storybookjs/labs/pull/74) [`eb86076`](https://github.com/storybookjs/labs/commit/eb860769e17254e7b47ff71031a9b5f7ac1a8186) Thanks [@huang-julien](https://github.com/huang-julien)! - use simple-icons due to iconify using DOMPurify

## 0.4.1

### Patch Changes

- [#72](https://github.com/storybookjs/labs/pull/72) [`914ac3e`](https://github.com/storybookjs/labs/commit/914ac3ebaf8feb9e320aca5bab1ed3d418a9fac4) Thanks [@huang-julien](https://github.com/huang-julien)! - Fix the devtools not showing up by inverting the skip conditions

## 0.4.0

### Minor Changes

- [#52](https://github.com/storybookjs/labs/pull/52) [`4d3b172`](https://github.com/storybookjs/labs/commit/4d3b172e88f55451049577e17493292b801abbc3) Thanks [@huang-julien](https://github.com/huang-julien)! - Add a `buildWithApp` option that builds the static Storybook during the app's production build. `true` writes it inside the app's output at the mount path (`dist/__storybook` by default), so one deployment serves the app and Storybook at the same URLs as the dev server; `{ outputDir }` writes it elsewhere for frameworks that assemble their own output, such as Nuxt. Not supported with Angular or Next.js, whose production builds do not run through Vite.

- [#51](https://github.com/storybookjs/labs/pull/51) [`c8df7cc`](https://github.com/storybookjs/labs/commit/c8df7ccda73e2937faeb576dabc026790f888d86) Thanks [@huang-julien](https://github.com/huang-julien)! - Add a Storybook dock to Vite DevTools, which opens Storybook in an iframe at the plugin's `base` path. It is on by default; Is buggy with vite-devtools <= 0.9.1

## 0.3.0

### Minor Changes

- [#38](https://github.com/storybookjs/labs/pull/38) [`275bf0d`](https://github.com/storybookjs/labs/commit/275bf0d6e48bbfb19f8012de546f2d8c128e17df) Thanks [@huang-julien](https://github.com/huang-julien)! - Export `isRunningInVitePlugin()` so your own Vite plugins can tell whether Storybook, started by the plugin, is loading the config.

## 0.2.0

### Minor Changes

- [#17](https://github.com/storybookjs/labs/pull/17) [`a9e0ac4`](https://github.com/storybookjs/labs/commit/a9e0ac4879ee61c6329844f583f95099a3b1ea79) Thanks [@huang-julien](https://github.com/huang-julien)! - Add an Angular CLI `dev-server` builder (`"builder": "@storybook/vite-plugin/angular:dev-server"`) and a `@storybook/vite-plugin/angular` entry exporting `createStorybookMiddleware`, so `ng serve` hosts Storybook on the same port.

- [#19](https://github.com/storybookjs/labs/pull/19) [`d43d431`](https://github.com/storybookjs/labs/commit/d43d43188e0e610ae992f17a9d8d4e58cd8343ef) Thanks [@huang-julien](https://github.com/huang-julien)! - Add a `@storybook/vite-plugin/nextjs` entry exporting `startNextDevServer`, which replaces `next dev` with a custom server that hosts Storybook on the same port, and `createStorybookMiddleware` for existing Next.js custom servers. The middleware from `@storybook/vite-plugin/angular` now also exposes `ownsUpgrade` and accepts an explicit `httpServer`.

## 0.1.0

### Minor Changes

- [#1](https://github.com/storybookjs/labs/pull/1) [`a506284`](https://github.com/storybookjs/labs/commit/a506284a822a9b9050d916ce5b8d46cfdd1801c1) Thanks [@huang-julien](https://github.com/huang-julien)! - Add the Vite plugin: run Storybook inside your app’s Vite dev server and serve it under a configurable base path (/__storybook by default), instead of starting a separate storybook dev process.

- [#11](https://github.com/storybookjs/labs/pull/11) [`0fdc873`](https://github.com/storybookjs/labs/commit/0fdc8737283ec7599647b7c51f25a983a5cf2ccf) Thanks [@huang-julien](https://github.com/huang-julien)! - Register the embedded Storybook in Storybook's runtime instance registry so `storybook tools` and the skills commands can find and attach to it while the host Vite server runs.

- [#16](https://github.com/storybookjs/labs/pull/16) [`0a322da`](https://github.com/storybookjs/labs/commit/0a322da8c78552cf4a0dd44a5384beca3d77e7f7) Thanks [@huang-julien](https://github.com/huang-julien)! - Require Storybook `11.0.0-beta.1` or later (including later 11.x prereleases) as a peer dependency.

### Patch Changes

- [#14](https://github.com/storybookjs/labs/pull/14) [`f150952`](https://github.com/storybookjs/labs/commit/f15095202444686d7a8f487db01d39383b32c0e6) Thanks [@huang-julien](https://github.com/huang-julien)! - Tag Storybook telemetry events with the plugin version and mode (embedded or dedicated), so `dev` and `build` runs through the Vite plugin can be told apart from the Storybook CLI.

- [#13](https://github.com/storybookjs/labs/pull/13) [`0654763`](https://github.com/storybookjs/labs/commit/0654763e62477eb21594e7a72a10158f7ace6cac) Thanks [@huang-julien](https://github.com/huang-julien)! - Start Storybook's change detection when the embedded Storybook starts, so `storybook tools stories changed` no longer hangs waiting for change-detection readiness against a host Vite server.
