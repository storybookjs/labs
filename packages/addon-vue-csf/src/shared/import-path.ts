import { isAbsolute, relative } from 'pathe';

/**
 * Converts a path to an import path relative to `cwd`, as in Storybook's index and `parameters.fileName`. A path on another Windows drive stays absolute.
 */
export function toImportPath(path: string, cwd: string): string {
  const relativePath = relative(cwd, path);
  if (isAbsolute(relativePath)) return relativePath;
  return /^\.\.?\//.test(relativePath) ? relativePath : `./${relativePath}`;
}
