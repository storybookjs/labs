import { readFile, stat } from 'node:fs/promises';

import { analyzeVueCsf, type VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';

export interface VueCsfPluginOptions {
  /** Stories files to compile. Defaults to `/\.stories\.vue$/`. */
  include?: RegExp;
}

/** What the plugins of one `vueCsfPlugin()` call share. */
export interface VueCsfPluginContext {
  /**
   * Whether a module id is a stories file itself, and not one of the modules a bundler makes from
   * it (`?vue&type=script`, `?raw`).
   */
  isStoriesFile: (id: string) => boolean;
  /**
   * A stories file's analysis. With `source`, the analysis of that text; without, the cached one
   * when the file's size and modification time are unchanged, or a new one read from disk.
   */
  analyze: (filename: string, source?: string) => Promise<VueCsfAnalysis>;
  /** Drops the cached analysis of the file a module id belongs to. */
  forget: (id: string) => void;
}

/**
 * The file of a module id, and its query when it has one. A module id is a path with an optional
 * `?query`, not a URL: a `#` is part of the path (a folder named `C#`), so URL parsers do not fit.
 */
export function parseModuleId(id: string): { file: string; query?: string } {
  const queryStart = id.indexOf('?');
  return queryStart === -1
    ? { file: id }
    : { file: id.slice(0, queryStart), query: id.slice(queryStart + 1) };
}

export function createPluginContext(options: VueCsfPluginOptions = {}): VueCsfPluginContext {
  const { source, flags } = options.include ?? /\.stories\.vue$/;
  // Without `g` and `y`, which make `test` depend on the previous call.
  const include = new RegExp(source, flags.replace(/[gy]/g, ''));

  const analyses = new Map<
    string,
    { mtimeMs?: number; size?: number; source: string; analysis: VueCsfAnalysis }
  >();

  return {
    isStoriesFile(id) {
      const { file, query } = parseModuleId(id);
      return query === undefined && include.test(file);
    },
    async analyze(filename, source) {
      const cached = analyses.get(filename);
      if (source !== undefined && cached?.source === source) return cached.analysis;
      const stats = await stat(filename).catch(() => undefined);
      if (
        source === undefined &&
        cached &&
        cached.mtimeMs === stats?.mtimeMs &&
        cached.size === stats?.size
      ) {
        return cached.analysis;
      }
      const text = source ?? (await readFile(filename, 'utf8'));
      const analysis = analyzeVueCsf(text, filename);
      analyses.set(filename, {
        mtimeMs: stats?.mtimeMs,
        size: stats?.size,
        source: text,
        analysis,
      });
      return analysis;
    },
    forget(id) {
      analyses.delete(parseModuleId(id).file);
    },
  };
}
