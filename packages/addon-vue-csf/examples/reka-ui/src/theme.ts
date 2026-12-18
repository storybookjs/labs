import type { InjectionKey } from 'vue';

/** Injection key of the theme that `.storybook/preview.ts` provides. */
export const themeKey: InjectionKey<{ name: string; progressLabel: string }> = Symbol('theme');
