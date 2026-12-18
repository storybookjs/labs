import type { Node, Statement } from '@babel/types';
import { babelParse, MagicString } from 'vue/compiler-sfc';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { declaredValueNames } from '../../../compiler-shared/analyze/script.ts';
import { VueCsfError } from '../../../compiler-shared/errors.ts';
import { ID, RUNTIME_ID, type TransformVueCsfResult } from '../../shared/generated-code.ts';
import { runtimeImport, storyExports } from './story-exports.ts';

export interface TransformVueCsfOptions {
  /** Module compiled by `@vitejs/plugin-vue` from the stories file. */
  code: string;
  /** Path of the stories file. */
  filename: string;
  /** Result of `analyzeVueCsf()` for the stories file. */
  analysis: VueCsfAnalysis;
}

type Positioned<T extends Node = Node> = T & { start: number; end: number };

/**
 * Replaces the default export with a local constant, as a CSF factories file has none.
 *
 * @example
 * ```js
 * // Before
 * export default _sfc_main;
 *
 * // After
 * const __vueCsf_component = _sfc_main;
 * ```
 */
function replaceDefaultExport(s: MagicString, body: Statement[], filename: string) {
  const exportDefault = body.find((statement) => statement.type === 'ExportDefaultDeclaration');
  if (!exportDefault) {
    throw new VueCsfError(filename, 'the compiled component has no default export');
  }
  const declaration = exportDefault.declaration as Positioned;
  if (
    declaration.type === 'FunctionDeclaration' ||
    declaration.type === 'ClassDeclaration' ||
    declaration.type === 'TSDeclareFunction'
  ) {
    throw new VueCsfError(filename, 'unexpected default export in the compiled component');
  }
  s.overwrite((exportDefault as Positioned).start, declaration.start, `const ${ID.component} = `);
}

/** Whether a statement is the `import.meta.hot.accept()` handler of the Vue plugin. */
function isVueHmrHandler(statement: Statement, code: string): boolean {
  if (statement.type !== 'ExpressionStatement') return false;
  const { expression } = statement;
  if (expression.type !== 'CallExpression' || expression.callee.type !== 'MemberExpression') {
    return false;
  }
  const { start, end } = expression.callee as Positioned;
  const [handler] = expression.arguments as Positioned[];
  return (
    code.slice(start, end) === 'import.meta.hot.accept' &&
    (handler?.type === 'ArrowFunctionExpression' || handler?.type === 'FunctionExpression') &&
    code.slice(handler.start, handler.end).includes('__VUE_HMR_RUNTIME__')
  );
}

/**
 * Removes the Vue plugin code that a stories module cannot keep:
 *
 * - `export const _rerender_only`, which Storybook would take for a story;
 * - `export * from '…?vue&type=script…'`, in builds;
 * - the Vue HMR handler, so updates go to Storybook.
 */
function removeComponentOnlyCode(s: MagicString, body: Statement[], code: string) {
  for (const statement of body as Positioned<Statement>[]) {
    const isRerenderFlag =
      statement.type === 'ExportNamedDeclaration' &&
      statement.declaration?.type === 'VariableDeclaration' &&
      statement.declaration.declarations.some(
        (declarator) =>
          declarator.id.type === 'Identifier' && declarator.id.name === '_rerender_only'
      );
    const isScriptReexport =
      statement.type === 'ExportAllDeclaration' &&
      /\?vue&type=script\b/.test(statement.source.value);
    if (isRerenderFlag || isScriptReexport || isVueHmrHandler(statement, code)) {
      s.remove(statement.start, statement.end);
    }
  }
}

/** Returns the names that the compiled module imports or declares at its top level. */
function topLevelNames(body: Statement[]): Set<string> {
  return new Set(
    body.flatMap((statement) =>
      statement.type === 'ImportDeclaration'
        ? statement.specifiers.map(({ local }) => local.name)
        : declaredValueNames(statement)
    )
  );
}

/** Throws when a story's export name is already declared at the top level of the module. */
function checkExportNames(analysis: VueCsfAnalysis, names: ReadonlySet<string>, filename: string) {
  const taken = analysis.stories.find((story) => names.has(story.exportName));
  if (taken) {
    throw new VueCsfError(
      filename,
      `a story cannot have the export name "${taken.exportName}": the code Vue compiles from the file already declares \`${taken.exportName}\`. Give the story another \`export-name\`.`
    );
  }
}

/**
 * Turns the stories component compiled by `@vitejs/plugin-vue` into a CSF factories module, with one export per story.
 */
export function transformVueCsf(options: TransformVueCsfOptions): TransformVueCsfResult {
  const { code, filename, analysis } = options;
  const s = new MagicString(code);
  const { body } = babelParse(code, { sourceType: 'module', plugins: ['typescript'] }).program;

  const names = topLevelNames(body);
  const metaIsHere = names.has(ID.meta);
  checkExportNames(analysis, names, filename);
  replaceDefaultExport(s, body, filename);
  removeComponentOnlyCode(s, body, code);
  s.prepend(runtimeImport(RUNTIME_ID, metaIsHere));
  s.append(storyExports({ filename, analysis, metaIsHere }));

  return {
    code: s.toString(),
    map: s.generateMap({ hires: 'boundary', source: filename, includeContent: true }),
  };
}
