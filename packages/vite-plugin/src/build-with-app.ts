import { existsSync, readdirSync } from 'node:fs';

import { join, relative, resolve } from 'pathe';

import type { UserOptions } from './types.ts';

type AppBuildOutputDirOptions = {
  /** Vite's resolved project root. */
  root: string;
  /** Vite's `build.outDir` of the app build, as configured. */
  outDir: string;
  /** Normalized Storybook mount path, `/` or `/segment` without a trailing slash. */
  base: string;
  buildWithApp: Exclude<UserOptions['buildWithApp'], false | undefined>;
};

/**
 * Where the static Storybook goes when it is built alongside the app: under the app's own output
 * at the mount path, so a deployment serves it at the URL the dev server uses, unless the user
 * chose a directory.
 *
 * Storybook empties its output directory first, so a directory that holds the app build, or a
 * mount path that leaves the app's output, is rejected instead of being wiped. Directories with
 * other content are caught by {@link assertStorybookOutputDir}.
 */
export function resolveAppBuildOutputDir({
  root,
  outDir,
  base,
  buildWithApp,
}: AppBuildOutputDirOptions): string {
  const appOutDir = resolve(root, outDir);
  const custom = typeof buildWithApp === 'object' ? buildWithApp.outputDir : undefined;

  if (custom === undefined && base === '/') {
    throw new Error(
      "The Storybook Vite plugin cannot build Storybook into the app's output directory when " +
        "`base` is '/'. Set `base` to a sub-path such as '/__storybook', or set " +
        '`buildWithApp.outputDir`.'
    );
  }

  const outputDir =
    custom === undefined ? resolve(appOutDir, base.slice(1)) : resolve(root, custom);
  if (custom === undefined && !contains(appOutDir, outputDir)) {
    throw new Error(
      `The Storybook Vite plugin cannot build Storybook into '${outputDir}': the \`base\` ` +
        `'${base}' leaves the app's output directory '${appOutDir}'. Use a \`base\` without ` +
        "'..' segments, or set `buildWithApp.outputDir`."
    );
  }
  if (contains(outputDir, appOutDir) || contains(outputDir, root)) {
    throw new Error(
      `The Storybook Vite plugin cannot build Storybook into '${outputDir}': Storybook empties ` +
        'its output directory, which would delete ' +
        (contains(outputDir, root) ? 'the project.' : `the app build in '${appOutDir}'.`) +
        ' Set `buildWithApp.outputDir` to a directory of its own.'
    );
  }
  return outputDir;
}

/**
 * Storybook empties its output directory, so one that already holds something other than a
 * previous static Storybook, such as the app's assets or sources, fails the build instead.
 */
export function assertStorybookOutputDir(outputDir: string): void {
  if (
    !existsSync(outputDir) ||
    existsSync(join(outputDir, 'iframe.html')) ||
    readdirSync(outputDir).length === 0
  ) {
    return;
  }
  throw new Error(
    `The Storybook Vite plugin cannot build Storybook into '${outputDir}': the directory is not ` +
      'empty and does not hold a previous Storybook build, and Storybook would delete its ' +
      'content. Set `base` or `buildWithApp.outputDir` to a directory of its own.'
  );
}

/** Whether `child` is `parent` itself or lies inside it. */
function contains(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path === '' || (!path.startsWith('..') && !/^(?:[a-zA-Z]:|\/)/.test(path));
}
