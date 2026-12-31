import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';

import { dirname, isAbsolute, normalize, resolve } from 'pathe';

import { toImportPath } from '../../shared/import-path.ts';
import { type CsfSourceStory, sfcToCsfSource } from '../compiler/csf-source.ts';
import { quoteString } from '../compiler/text.ts';
import { cacheFileFor, cacheImportSource } from './paths.ts';
import { createRestore, type Restore } from './restore.ts';

export interface CsfCacheFile extends Restore {
  /** Import path of the stories file (`./src/Button.stories.vue`). */
  importPath: string;
  /** Import path of the generated CSF file. */
  cacheImportPath: string;
  /** Absolute path of the generated CSF file. */
  cacheFile: string;
  /** Stories with the addon's own snippets and warnings. */
  stories: CsfSourceStory[];
  /** The meta `id`, used for story ids when set. */
  metaId?: string;
}

const pending = new Map<string, Promise<unknown>>();

/** Atomically writes `code` to `file` unless unchanged. Writes to the same file are queued. */
async function publish(file: string, code: string): Promise<void> {
  const write = async () => {
    const current = await readFile(file, 'utf8').catch(() => undefined);
    if (current === code) return;
    await mkdir(dirname(file), { recursive: true });
    const temporary = `${file}.${crypto.randomUUID()}.tmp`;
    try {
      await writeFile(temporary, code, { flag: 'wx' });
      await rename(temporary, file);
    } catch (error) {
      // `EEXIST`: the file is not ours to remove.
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        await unlink(temporary).catch(() => {});
      }
      throw error;
    }
  };
  const previous = pending.get(file) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(write);
  pending.set(file, current);
  try {
    await current;
  } finally {
    if (pending.get(file) === current) pending.delete(file);
  }
}

/**
 * Writes the CSF file of a `.stories.vue` file to Storybook's cache folder, and returns how to map the renderer's output back to the stories file.
 */
export async function writeCsfCacheFile(
  importPath: string,
  cwd: string = process.cwd()
): Promise<CsfCacheFile> {
  const storiesFile = isAbsolute(importPath) ? importPath : resolve(cwd, importPath);
  const cacheFile = cacheFileFor(storiesFile, cwd);
  const originals = new Map<string, string>();
  const csf = sfcToCsfSource(await readFile(storiesFile, 'utf8'), storiesFile, {
    rewriteImport: (specifier) => {
      const rewritten = cacheImportSource(specifier, storiesFile, cacheFile);
      if (rewritten !== specifier) originals.set(rewritten, specifier);
      return rewritten;
    },
  });

  await publish(cacheFile, csf.code);

  const realImportPath = toImportPath(storiesFile, cwd);
  const cacheImportPath = toImportPath(cacheFile, cwd);
  return {
    importPath: realImportPath,
    cacheImportPath,
    cacheFile,
    stories: csf.stories,
    ...(csf.metaId !== undefined && { metaId: csf.metaId }),
    ...createRestore({
      replacements: [
        [normalize(cacheFile), normalize(storiesFile)],
        [cacheImportPath, realImportPath],
        [cacheImportPath.replace(/^\.\//, ''), realImportPath.replace(/^\.\//, '')],
        ...[...originals].flatMap(([absolute, original]): [string, string][] => [
          [quoteString(absolute, "'"), quoteString(original, "'")],
          [quoteString(absolute, '"'), quoteString(original, '"')],
        ]),
      ],
      cachePaths: [cacheImportPath, normalize(cacheFile)],
      importPath: realImportPath,
      cwd,
    }),
  };
}
