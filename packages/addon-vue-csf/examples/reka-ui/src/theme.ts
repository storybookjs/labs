import type { InjectionKey } from 'vue';

/** Provided to every Vue app by the preview's `setup()` (see `.storybook/preview.ts`). */
export const themeKey: InjectionKey<{ name: string; progressLabel: string }> = Symbol('theme');
