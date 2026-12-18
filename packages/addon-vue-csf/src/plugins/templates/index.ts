import { normalize } from 'pathe';
import type { UnpluginOptions } from 'unplugin';

import { parseModuleId, type VueCsfTemplateCompilationOptions } from '../shared/context.ts';
import { TEMPLATES_PLUGIN_NAME } from '../shared/names.ts';
import { compileTemplates } from './compiler/compile-templates.ts';

const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?|vue)$/;
// The style and template blocks of a `.vue` file are requested with `type=style` and `type=template`.
const NOT_SCRIPT_BLOCK = /\btype=(?!script)/;
const PACKAGE_NAME = /^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/;

/**
 * Creates the plugin that compiles `template` strings at build time. Files in `include` compile every returned component; other files outside `node_modules`, only CSF `render` and `decorators`.
 */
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
      // Packages in `include` are not pre-bundled: a pre-bundled package skips `transform`.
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
