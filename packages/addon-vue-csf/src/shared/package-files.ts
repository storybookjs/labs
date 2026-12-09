import { readFileSync } from 'node:fs';

import { resolvePathSync } from 'mlly';
import { dirname, join } from 'pathe';

/**
 * The file an entry point of this package (`./internal/runtime`) points at, from its
 * `package.json` `exports`. Read from `package.json` rather than resolved, so the path is known
 * whether or not the package is built (the unit tests run on the sources). The path uses forward
 * slashes on every platform.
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
    throw new Error(`@storybook/addon-vue-csf has no "${subpath}" export`);
  }
  return join(dirname(packageJson), target);
}
