import { readFileSync } from 'node:fs';

import { resolvePathSync } from 'mlly';
import { dirname, join } from 'pathe';

import { VueCsfPackageExportError } from '../compiler-shared/errors.ts';

/**
 * Returns the absolute path of an export of this package, such as `./internal/runtime`. Read from `package.json` rather than resolved, so it also works on the unbuilt sources.
 *
 * @throws When `package.json` has no such export.
 */
export function packageFile(subpath: string): string {
  const packageJson = resolvePathSync('@storybook/addon-vue-csf/package.json', {
    url: import.meta.url,
  });
  const { exports } = JSON.parse(readFileSync(packageJson, 'utf8')) as {
    exports: Record<string, string>;
  };
  const target = exports[subpath];
  if (typeof target !== 'string') {
    throw new VueCsfPackageExportError(subpath);
  }
  return join(dirname(packageJson), target);
}
