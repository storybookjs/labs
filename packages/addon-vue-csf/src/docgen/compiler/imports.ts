import type { VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';
import { quoteString } from './text.ts';

export interface ScriptImports {
  /** One import statement per name, with the sources rewritten. */
  statements: string[];
  /** Each imported name as an import statement of its own, with its source as written. */
  byLocal: Map<string, string>;
}

const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

function importStatement(local: string, imported: string, from: string): string {
  if (imported === 'default') return `import ${local} from ${from};`;
  if (imported === '*') return `import * as ${local} from ${from};`;
  const name = IDENTIFIER.test(imported) ? imported : JSON.stringify(imported);
  return `import { ${name === local ? local : `${name} as ${local}`} } from ${from};`;
}

/**
 * The names a stories file imports, each once, without the preview. The CSF text is read, not run:
 * an import for its side effects is left out.
 */
export function scriptImports(
  analysis: VueCsfAnalysis,
  rewriteImport: (source: string) => string = (source) => source
): ScriptImports {
  const statements: string[] = [];
  const byLocal = new Map<string, string>();
  for (const { source, specifiers } of analysis.imports) {
    // The preview is only used by the meta call, which is not copied. Both script blocks can
    // import the same name.
    const copied = specifiers.filter(
      ({ local }) => local !== analysis.meta.previewLocal && !byLocal.has(local)
    );
    if (copied.length === 0) continue;
    const from = quoteString(rewriteImport(source.value), "'");
    for (const { local, imported } of copied) {
      byLocal.set(local, importStatement(local, imported, quoteString(source.value, "'")));
      statements.push(importStatement(local, imported, from));
    }
  }
  return { statements, byLocal };
}
