import { normalize } from 'pathe';

import { VueCsfError } from '../../compiler-shared/errors.ts';
import { toImportPath } from './paths.ts';
import { escapeRegExp } from '../compiler/text.ts';

/** Absolute POSIX, Windows drive or UNC path after a space, quote, `(`, `=` or `:`. */
const ABSOLUTE_PATH = /(?<=^|[\s'"`(=:])(?:[A-Za-z]:[\\/]|\\\\|\/)[^\s'"`()<>]+/g;

/**
 * Shortens the absolute paths in a message.
 *
 * @example
 * ```ts
 * displayPaths('in /project/src/Button.vue', '/project'); // 'in ./src/Button.vue'
 * displayPaths('in /project/node_modules/vue/index.js', '/project'); // 'in vue/index.js'
 * ```
 */
export function displayPaths(text: string, cwd: string = process.cwd()): string {
  const root = `${normalize(cwd)}/`;
  return text.replace(ABSOLUTE_PATH, (match) => {
    const written = match.replace(/[.,;!?]+$/, '');
    const path = normalize(written);
    const nodeModules = path.lastIndexOf('/node_modules/');
    if (nodeModules === -1 && !path.startsWith(root)) return match;
    const shown =
      nodeModules === -1
        ? toImportPath(path, root)
        : path.slice(nodeModules + '/node_modules/'.length);
    return shown + match.slice(written.length);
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
    replacements.reduce((result, [from, to]) => result.replaceAll(from, to), text);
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
        .filter((line) => !/^\s*>?\s*\d+\s*\|/.test(line) && !/^\s*\|\s*\^/.test(line))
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
        ? message.replace(error.filename, importPath)
        : `${importPath}: ${displayPaths(message, cwd)}`,
  };
}
