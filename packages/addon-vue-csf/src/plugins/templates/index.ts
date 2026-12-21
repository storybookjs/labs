import { existsSync } from 'node:fs';

import { dirname, join, normalize, resolve } from 'pathe';
import type { UnpluginOptions } from 'unplugin';

import { parseModuleId, type VueCsfTemplateCompilationOptions } from '../shared/context.ts';
import { TEMPLATES_PLUGIN_NAME } from '../shared/names.ts';
import { compileTemplates } from './compiler/compile-templates.ts';

const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?|vue)$/;
// The style and template blocks of a `.vue` file are requested with `type=style` and `type=template`.
const NOT_SCRIPT_BLOCK = /\btype=(?!script)/;
const PACKAGE_NAME = /^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/;

/** Whether `node_modules/<name>` is in `root` or one of its parents, where Node looks for packages. */
function hasPackage(root: string, name: string): boolean {
  for (let dir = root; ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'node_modules', name))) return true;
    if (dirname(dir) === dir) return false;
  }
}

/** Splits the string entries of `include` into paths from `root` and package names: an existing path wins. */
function classify(include: (string | RegExp)[], root: string) {
  const paths: string[] = [];
  const packages: string[] = [];
  for (const entry of include) {
    if (typeof entry !== 'string') continue;
    const path = resolve(root, entry);
    if (!existsSync(path) && PACKAGE_NAME.test(entry)) packages.push(entry);
    else paths.push(path);
  }
  return { paths, packages };
}

/**
 * Creates the plugin that compiles `template` strings at build time. Files in `include` compile every returned component; other files outside `node_modules`, only CSF `render` and `decorators`.
 */
export function templatesPlugin({
  include = [],
}: VueCsfTemplateCompilationOptions = {}): UnpluginOptions {
  const patterns = include.filter((entry): entry is RegExp => typeof entry !== 'string');
  let { paths, packages } = classify(include, process.cwd());
  const isIncluded = (file: string) =>
    patterns.some((pattern) => pattern.test(file)) ||
    paths.some((path) => file === path || file.startsWith(`${path}/`)) ||
    packages.some((name) => file.includes(`/node_modules/${name}/`));
  const warned = new Set<string>();

  return {
    name: TEMPLATES_PLUGIN_NAME,
    vite: {
      // Packages in `include` are not pre-bundled: a pre-bundled package skips `transform`.
      config: (config) => ({
        optimizeDeps: {
          exclude: classify(include, resolve(config?.root ?? process.cwd())).packages,
        },
      }),
      configResolved(config) {
        ({ paths, packages } = classify(include, config.root));
        for (const entry of include) {
          if (typeof entry !== 'string') continue;
          const found = packages.includes(entry)
            ? hasPackage(config.root, entry)
            : existsSync(resolve(config.root, entry));
          if (found) continue;
          config.logger.warn(
            `[${TEMPLATES_PLUGIN_NAME}] \`templateCompilation.include\` lists "${entry}", which is neither a file, a folder nor an installed package.`
          );
        }
      },
    },
    transform: {
      filter: { code: 'template' },
      handler(code, id) {
        const { file, query = '' } = parseModuleId(id);
        if (!SCRIPT_FILE.test(file) || NOT_SCRIPT_BLOCK.test(query)) return undefined;
        const filename = normalize(file);
        const included = isIncluded(filename);
        if (!included && filename.includes('/node_modules/')) return undefined;
        return compileTemplates({
          code,
          filename,
          components: included ? 'returned' : 'csf',
          onWarn: (message) => {
            const key = `${filename}\0${message}`;
            if (warned.has(key)) return;
            warned.add(key);
            this.warn(message);
          },
        });
      },
    },
  };
}
