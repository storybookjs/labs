import { existsSync } from 'node:fs';

import { isAbsolute, normalize } from 'pathe';

import { VueCsfError } from '../../compiler-shared/errors.ts';
import { escapeRegExp } from '../../shared/escape-regexp.ts';
import { toImportPath } from '../../shared/import-path.ts';

/** Absolute POSIX, Windows drive or UNC path after a space, quote, `(`, `=` or `:`. */
const ABSOLUTE_PATH = /(?<=^|[\s'"`(=:])(?:[A-Za-z]:[\\/]|\\\\|\/)[^\s'"`()<>]+/g;

/** `text` without its trailing `.,;!?`. */
function withoutTrailingPunctuation(text: string): string {
  let end = text.length;
  while (end > 0 && '.,;!?'.includes(text[end - 1]!)) end--;
  return text.slice(0, end);
}

/**
 * Shows the absolute paths of a message relative to the project, and those in a package from the package name. A path outside the project is shown relative to it only when it exists; any other text that looks like a path is kept.
 *
 * @example
 * ```ts
 * displayPaths('in /project/src/Button.vue', '/project'); // 'in ./src/Button.vue'
 * displayPaths('in /project/node_modules/vue/index.js', '/project'); // 'in vue/index.js'
 * displayPaths('in /shared/Button.vue', '/project'); // 'in ../shared/Button.vue'
 * ```
 */
export function displayPaths(text: string, cwd: string = process.cwd()): string {
  const root = normalize(cwd);
  return text.replace(ABSOLUTE_PATH, (match, offset: number) => {
    // `https://…`, `file:///…`
    if (match.startsWith('//') && text[offset - 1] === ':') return match;
    const written = withoutTrailingPunctuation(match);
    const path = normalize(written);
    const nodeModules = path.lastIndexOf('/node_modules/');
    if (nodeModules !== -1) {
      return path.slice(nodeModules + '/node_modules/'.length) + match.slice(written.length);
    }
    const shown = toImportPath(path, root);
    const isShown =
      path.startsWith(`${root}/`) ||
      // Outside the project: a file or folder on this drive, not a UNC path.
      (!path.startsWith('//') && !isAbsolute(shown) && existsSync(path));
    return isShown ? shown + match.slice(written.length) : match;
  });
}

/** Maps the renderer's output about the CSF file back to the stories file. */
export interface Restore {
  /** Replaces the CSF file's paths and import sources with the stories file's ones. */
  restore: (text: string) => string;
  /**
   * Applies `restore` to an error message, removes CSF positions and code frames, and notes that it was reported on the generated CSF code.
   */
  restoreMessage: (message: string) => string;
}

export interface RestoreOptions {
  /** `[from, to]` pairs of CSF file text and the stories file text replacing it. */
  replacements: [string, string][];
  /** Import path and absolute path of the CSF file. */
  cachePaths: string[];
  /** Import path of the stories file. */
  importPath: string;
  /** Root that displayed paths are relative to. */
  cwd: string;
}

/** Creates the {@link Restore} functions. */
export function createRestore(options: RestoreOptions): Restore {
  const { replacements, cachePaths, importPath, cwd } = options;
  const restore = (text: string) =>
    replacements.reduce((result, [from, to]) => result.replaceAll(from, () => to), text);
  return {
    restore,
    restoreMessage: (message) => {
      let text = message;
      // Drop the CSF source the renderer appends after the message, under the file's path.
      for (const path of cachePaths) {
        const at = text.indexOf(`\n\n${path}:\n`);
        if (at !== -1) text = text.slice(0, at);
        // `file.ts:3:41`
        text = text.replaceAll(new RegExp(`(${escapeRegExp(path)}):\\d+:\\d+`, 'g'), '$1');
      }
      text = text
        .split('\n')
        // Code frames: `> 3 | export default …` and `    | ^`.
        .filter((line) => !/^\s*(?:>\s*)?\d+\s*\|/.test(line) && !/^\s*\|\s*\^/.test(line))
        // Positions in the CSF file: `(3:0)` at the end of a line, `(line 3, col 41)`.
        .map((line) => line.replace(/:? \(\d+:\d+\)$/, '').replace(/ \(line \d+, col \d+\)/g, ''))
        // A line that only named the CSF file.
        .filter((line) => !cachePaths.includes(line.trim()))
        .join('\n');
      text = displayPaths(restore(text).trimEnd(), cwd);
      return `${text}\n\nReported on the CSF code the Vue CSF addon generates from ${importPath} for the Vue renderer, not on the stories file itself.`;
    },
  };
}

/** Builds the error returned when a stories file's CSF file cannot be generated. */
export function csfCacheError(
  importPath: string,
  error: unknown,
  cwd: string = process.cwd()
): { name: string; message: string } {
  const message = error instanceof Error ? error.message : String(error);
  return {
    name: 'Vue CSF stories file could not be read',
    message:
      // A `VueCsfError` names the file already.
      error instanceof VueCsfError
        ? message.replace(error.filename, () => importPath)
        : `${importPath}: ${displayPaths(message, cwd)}`,
  };
}
