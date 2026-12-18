import type { VueCsfAnalysis } from '../../compiler-shared/analyze/index.ts';
import { quoteString } from './text.ts';

/** Imports of a stories file, one name per statement. */
export interface ScriptImports {
  /** Statements for the CSF code, with rewritten sources. */
  statements: string[];
  /** Statement of each local name, with the original source. */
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
 * Collects the script imports of a stories file, once per name, except the preview import and side-effect imports.
 */
export function scriptImports(
  analysis: VueCsfAnalysis,
  rewriteImport: (source: string) => string = (source) => source
): ScriptImports {
  const statements: string[] = [];
  const byLocal = new Map<string, string>();
  for (const { source, specifiers } of analysis.imports) {
    // Skip the preview and names already seen: both script blocks can import the same name.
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
