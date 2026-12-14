---
'vitest-plugin-sveltekit': patch
---

Support SvelteKit 3.5.2 and 3.5.3 in place of 3.2.0. Replace the 3.2.0 patch with `patches/@sveltejs__kit@3.5.3.patch`, which works for both versions. See "SvelteKit patch" in the README. `storybook build` now defines SvelteKit's `__SVELTEKIT_HAS_*` build constants, which SvelteKit 3.5 reads when its client runtime loads.
