import { digest } from 'ohash';
import { basename, dirname, isAbsolute, join, normalize, relative, resolve } from 'pathe';
import {
  createModuleResolver,
  jsTsSourceExtensions,
  type ModuleResolver,
  resolvePathInStorybookCache,
} from 'storybook/internal/common';
import { hasProtocol } from 'ufo';

/**
 * Converts a path to an import path relative to `cwd`. A path on another Windows drive stays absolute.
 */
export function toImportPath(path: string, cwd: string): string {
  const relativePath = relative(cwd, path);
  if (isAbsolute(relativePath)) return relativePath;
  return /^\.\.?\//.test(relativePath) ? relativePath : `./${relativePath}`;
}

let resolver: ModuleResolver | undefined;
/** Resolves modules like the Vue renderer resolves `meta.component`. */
const getResolver = () =>
  (resolver ??= createModuleResolver({
    extensions: ['.vue', ...jsTsSourceExtensions],
    mainFields: ['module', 'main'],
    tsconfig: 'auto',
  }));

function resolveFrom(file: string, specifier: string): string | undefined {
  try {
    return normalize(getResolver().resolveFileSync(file, specifier));
  } catch {
    return undefined;
  }
}

/**
 * Rewrites an import source of the stories file to import the same module from the CSF file.
 *
 * - Relative: made absolute.
 * - Absolute path or URL: kept.
 * - Bare: kept if it resolves the same from both files or not at all, else made absolute.
 */
export function cacheImportSource(
  specifier: string,
  storiesFile: string,
  cacheFile: string
): string {
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    return resolve(dirname(storiesFile), specifier);
  }
  if (isAbsolute(specifier) || hasProtocol(specifier)) return specifier;
  const resolved = resolveFrom(storiesFile, specifier);
  // Unresolvable the renderer's way (e.g. an alias only Vite knows): kept as written.
  if (!resolved || resolveFrom(cacheFile, specifier) === resolved) return specifier;
  return resolved;
}

/**
 * Returns the path of a stories file's CSF file in the addon's cache folder.
 *
 * - In the project: `<project hash>/<path in project>.stories.ts`.
 * - Outside: `external/<folder hash>/<file name>.stories.ts`.
 */
export function cacheFileFor(storiesFile: string, cwd: string): string {
  const cacheRoot = resolvePathInStorybookCache('addon-vue-csf');
  const relativePath = relative(cwd, storiesFile);
  if (relativePath && !relativePath.startsWith('../') && !isAbsolute(relativePath)) {
    return join(cacheRoot, digest(normalize(cwd)).slice(0, 16), `${relativePath}.stories.ts`);
  }
  const folder = digest(dirname(storiesFile)).slice(0, 16);
  return join(cacheRoot, 'external', folder, `${basename(storiesFile)}.stories.ts`);
}
