import type { Plugin } from 'vite';
import { isRunningInVitePlugin } from '../self-guard';

interface Options {
  base: string;
}

export function minimalDevtoolsDock(options: Options): Plugin {
  return {
    name: 'devtools-storybook',
    apply: 'serve',
    devtools: {
      setup(context) {
        if (isRunningInVitePlugin()) return;
        context.docks.register({
          type: 'iframe',
          id: 'storybook',
          title: 'Storybook',
          icon: 'simple-icons:storybook',
          url: options.base,
        });
      },
    },
  };
}
