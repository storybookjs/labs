import { readFile } from 'node:fs/promises';

import { analyzeVueCsf, type VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';

export interface VueCsfTemplateCompilationOptions {
  /**
   * Files and packages where the `template` of every component a function returns is compiled.
   */
  include?: (string | RegExp)[];
}

export interface VueCsfPluginOptions {
  /** Stories files to compile.
   * @default /\.stories\.vue$/
   */
  include?: RegExp;
  /**
   * Enable Vue's runtime compiler.
   * @default true
   */
  runtimeCompiler?: boolean;
  /**
   * Compatibility for the case when Vue's runtime compiler is disabled with `runtimeCompiler: false`.
   * This option allows specifying what parts of the components should be compiled when the runtime compiler is disabled.
   * @default false
   */
  templateCompilation?: false | VueCsfTemplateCompilationOptions;
}

/** What the plugins of one `vueCsfPlugin()` call share. */
export interface VueCsfPluginContext {
  /**
   * Whether a module id is a stories file itself, and not one of the modules a bundler makes from
   * it (`?vue&type=script`, `?raw`).
   */
  isStoriesFile: (id: string) => boolean;
  /**
   * A stories file's analysis: of `source` when given, else the last one made for the file, or
   * one of the file on disk.
   */
  analyze: (filename: string, source?: string) => Promise<VueCsfAnalysis>;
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

  const analyses = new Map<string, { source: string; analysis: VueCsfAnalysis }>();

  return {
    isStoriesFile(id) {
      const { file, query } = parseModuleId(id);
      return query === undefined && include.test(file);
    },
    async analyze(filename, source) {
      const cached = analyses.get(filename);
      if (cached && (source === undefined || cached.source === source)) return cached.analysis;
      const text = source ?? (await readFile(filename, 'utf8'));
      const analysis = analyzeVueCsf(text, filename);
      analyses.set(filename, { source: text, analysis });
      return analysis;
    },
  };
}
