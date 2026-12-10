import { normalize } from 'pathe';

import { VueCsfError } from '../../compiler-shared/errors.ts';
import { toImportPath } from './paths.ts';
import { escapeRegExp } from '../compiler/text.ts';

/** POSIX, Windows drive or UNC path after a space, a quote, a parenthesis, `=` or `:`. */
const ABSOLUTE_PATH = /(?<=^|[\s'"`(=:])(?:[A-Za-z]:[\\/]|\\\\|\/)[^\s'"`()<>]+/g;

/** Shows the paths of the project relative to it, and the ones of a package from the package. */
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

export interface Restore {
  /** Puts the stories file's own paths and import sources back into text about the CSF file. */
  restore: (text: string) => string;
  /**
   * An error message about the CSF file as one about the stories file: `restore`d, without the
   * positions and code frames that point into the CSF file, and saying where it comes from.
   */
  restoreMessage: (message: string) => string;
}

export interface RestoreOptions {
  /** Texts of the CSF file and what the stories file has in their place. */
  replacements: [string, string][];
  /** How the CSF file is named in messages. */
  cachePaths: string[];
  /** The stories file, as an index import path. */
  importPath: string;
  cwd: string;
}

export function createRestore(options: RestoreOptions): Restore {
  const { replacements, cachePaths, importPath, cwd } = options;
  const restore = (text: string) =>
    replacements.reduce((result, [from, to]) => result.replaceAll(from, to), text);
  return {
    restore,
    restoreMessage: (message) => {
      let text = message;
      // The renderer appends the CSF text it read, under its path.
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

/** The error of a provider that could not write the CSF file of a stories file. */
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
