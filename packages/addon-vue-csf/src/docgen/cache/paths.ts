import { digest } from 'ohash';
import { basename, dirname, isAbsolute, join, normalize, relative, resolve } from 'pathe';
import {
  createModuleResolver,
  jsTsSourceExtensions,
  type ModuleResolver,
  resolvePathInStorybookCache,
} from 'storybook/internal/common';
import { hasProtocol } from 'ufo';

/** A path as an index import path: relative to the project, starting with `./` or `../`. */
export function toImportPath(path: string, cwd: string): string {
  const relativePath = relative(cwd, path);
  // On another Windows drive there is no relative path.
  if (isAbsolute(relativePath)) return relativePath;
  return /^\.\.?\//.test(relativePath) ? relativePath : `./${relativePath}`;
}

let resolver: ModuleResolver | undefined;
/** Same resolution as the Vue renderer's for `meta.component`. */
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
 * The source to import `specifier` with from the CSF file, which lives elsewhere: an absolute path,
 * unless the specifier names the same file from there too.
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
  // Not resolvable like the renderer resolves (e.g. an alias only Vite knows): left as written.
  if (!resolved || resolveFrom(cacheFile, specifier) === resolved) return specifier;
  return resolved;
}

/**
 * `<hash of the project>/<path>` for a file in the project, `external/<hash of its folder>/<name>`
 * otherwise: projects can share a cache folder (`CACHE_DIR`).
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
