---
'@storybook/vite-plugin': minor
---

Add a `buildWithApp` option that builds the static Storybook during the app's production build. `true` writes it inside the app's output at the mount path (`dist/__storybook` by default), so one deployment serves the app and Storybook at the same URLs as the dev server; `{ outputDir }` writes it elsewhere for frameworks that assemble their own output, such as Nuxt. Not supported with Angular or Next.js, whose production builds do not run through Vite.
