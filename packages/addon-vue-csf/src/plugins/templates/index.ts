import { normalize } from 'pathe';
import type { UnpluginOptions } from 'unplugin';

import { parseModuleId, type VueCsfTemplateCompilationOptions } from '../shared/context.ts';
import { TEMPLATES_PLUGIN_NAME } from '../shared/names.ts';
import { compileTemplates } from './compiler/compile-templates.ts';

const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?|vue)$/;
// The style and template blocks of a `.vue` file are requested with `type=style` and `type=template`.
const NOT_SCRIPT_BLOCK = /\btype=(?!script)/;
const PACKAGE_NAME = /^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/;

/** Compiles the `template` strings of stories and decorators, for a Storybook without Vue's runtime compiler. */
export function templatesPlugin({
  include = [],
}: VueCsfTemplateCompilationOptions = {}): UnpluginOptions {
  const packages = include.filter(
    (entry): entry is string =>
      typeof entry === 'string' && PACKAGE_NAME.test(entry) && !SCRIPT_FILE.test(entry)
  );
  const isIncluded = (file: string) =>
    include.some((entry) =>
      typeof entry === 'string' ? file.includes(normalize(entry)) : entry.test(file)
    );

  return {
    name: TEMPLATES_PLUGIN_NAME,
    vite: {
      // A pre-bundled package does not go through `transform`.
      config: () => ({ optimizeDeps: { exclude: packages } }),
    },
    transform: {
      filter: { code: 'template' },
      handler(code, id) {
        const { file, query = '' } = parseModuleId(id);
        if (!SCRIPT_FILE.test(file) || NOT_SCRIPT_BLOCK.test(query)) return undefined;
        const filename = normalize(file);
        if (isIncluded(filename))
          return compileTemplates({ code, filename, components: 'returned' });
        if (filename.includes('/node_modules/')) return undefined;
        return compileTemplates({ code, filename });
      },
    },
  };
}
