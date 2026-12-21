import { readFile } from 'node:fs/promises';

import { analyzeVueCsf, type VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';

/** Options of the build-time compilation of `template` strings. */
export interface VueCsfTemplateCompilationOptions {
  /**
   * Files and packages where the `template` of every returned component is compiled.
   *
   * @default []
   */
  include?: (string | RegExp)[];
}

export interface VueCsfPluginOptions {
  /**
   * Stories files to compile.
   *
   * @default /\.stories\.vue$/
   */
  include?: RegExp;
  /**
   * Use Vue's build with the runtime compiler. Set to `false` for the runtime-only build.
   *
   * @default true
   */
  runtimeCompiler?: boolean;
  /**
   * What is compiled at build time with `runtimeCompiler: false`. Set to `false` to compile nothing.
   *
   * @default {}
   */
  templateCompilation?: false | VueCsfTemplateCompilationOptions;
}

/** State shared by the plugins created by one `vueCsfPlugin()` call. */
export interface VueCsfPluginContext {
  /** Whether `id` is a stories file, and not one of its sub-modules (`?vue&type=script`). */
  isStoriesFile: (id: string) => boolean;
  /** Analyzes a stories file, reusing its last analysis when `source` is unchanged. */
  analyze: (filename: string, source?: string) => Promise<VueCsfAnalysis>;
  /** Root of the project: Vite's `root` once the config is resolved. */
  root: string;
}

/**
 * Splits a module id into its file and query. Not parsed as a URL: `#` is part of the path.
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
    root: process.cwd(),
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
