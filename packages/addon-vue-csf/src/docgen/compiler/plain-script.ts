import { babelParse, parse as parseSfc } from 'vue/compiler-sfc';

/**
 * Returns the top-level `const` declarations of the plain `<script>`, as written, for the renderer to resolve the values that args read.
 */
export function plainScriptConstants(source: string, filename: string): string[] {
  const { script } = parseSfc(source, { filename, ignoreEmpty: false }).descriptor;
  if (!script) return [];
  const body = babelParse(script.content, {
    sourceType: 'module',
    plugins: script.lang === 'ts' ? ['typescript'] : [],
  }).program.body;
  return body.flatMap((statement) =>
    // `let` and `var` can be reassigned by statements the CSF code leaves out; `declare` names are not bindings the analysis checks.
    statement.type === 'VariableDeclaration' && statement.kind === 'const' && !statement.declare
      ? [script.content.slice(statement.start!, statement.end!)]
      : []
  );
}
