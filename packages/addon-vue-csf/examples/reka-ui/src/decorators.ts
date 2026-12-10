import type { Decorator } from '@storybook/vue3-vite';

// Not a stories file: its template is compiled because `main.ts` lists the file in
// `templateCompilation.include`.
export const withNote: Decorator = () => ({
  template: '<div><story /><p role="note">Decorated from a shared file</p></div>',
});
