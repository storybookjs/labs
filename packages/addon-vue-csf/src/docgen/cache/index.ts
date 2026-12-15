import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

import { dirname, isAbsolute, normalize, resolve } from 'pathe';

import { type CsfSourceStory, sfcToCsfSource } from '../compiler/csf-source.ts';
import { quoteString } from '../compiler/text.ts';
import { cacheFileFor, cacheImportSource, toImportPath } from './paths.ts';
import { createRestore, type Restore } from './restore.ts';

export interface CsfCacheFile extends Restore {
  /** Index-style import path of the stories file (`./src/Button.stories.vue`). */
  importPath: string;
  /** Index-style import path of the CSF file written for it, which the Vue renderer reads. */
  cacheImportPath: string;
  /** Absolute path of that CSF file. */
  cacheFile: string;
  stories: CsfSourceStory[];
  metaId?: string;
}

const pending = new Map<string, Promise<unknown>>();

/** Writes `code` to `file` unless it has it. A reader never sees half of it. */
async function publish(file: string, code: string): Promise<void> {
  const write = async () => {
    const current = await readFile(file, 'utf8').catch(() => undefined);
    if (current === code) return;
    await mkdir(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(temporary, code);
    await rename(temporary, file);
  };
  // Writes of the same file wait for each other.
  const previous = pending.get(file) ?? Promise.resolve();
  const current = previous.catch(() => {}).then(write);
  pending.set(file, current);
  try {
    await current;
  } finally {
    if (pending.get(file) === current) pending.delete(file);
  }
}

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
