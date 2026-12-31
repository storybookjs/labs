---
'@storybook/addon-vue-csf': patch
---

Fix the docgen server with Storybook 11.1, which calls docgen and story-docs providers with a list of inputs: `storybook build` failed with `Cannot read properties of undefined (reading 'type')`. Storybook 11.0 keeps working.
