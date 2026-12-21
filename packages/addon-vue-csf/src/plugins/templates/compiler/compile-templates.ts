import type { Node, ObjectExpression, ObjectProperty } from '@babel/types';
import { babelParse, compileTemplate, MagicString } from 'vue/compiler-sfc';

import { VueCsfError } from '../../../compiler-shared/errors.ts';
import type { TransformVueCsfResult } from '../../shared/generated-code.ts';
import { csfComponents, keyOf, returnedComponents, unwrap } from './find-components.ts';

type Positioned<T extends Node = Node> = T & { start: number; end: number };

function staticString(node: Node | undefined): string | undefined {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

export interface CompileTemplatesOptions {
  /** Source of the module. */
  code: string;
  /** Path of the module. */
  filename: string;
  /**
   * Compile the components returned by CSF `render` and `decorators` (`'csf'`), or by any function (`'returned'`).
   *
   * @default 'csf'
   */
  components?: 'csf' | 'returned';
  /** Called for each `template` left as written. */
  onWarn?: (message: string) => void;
}

/**
 * Replaces the static `template` of components, and of their inline `components`, with a precompiled `render`. Returns `undefined` when nothing changed or the module cannot be parsed.
 *
 * @example
 * ```js
 * // Before
 * export const withNote = () => ({ template: '<div><story /></div>' });
 *
 * // After
 * import * as __vueCsf_vue from 'vue';
 * export const withNote = () => ({ render: ((Vue) => { … })(__vueCsf_vue) });
 * ```
 */
export function compileTemplates({
  code,
  filename,
  components = 'csf',
  onWarn,
}: CompileTemplatesOptions): TransformVueCsfResult | undefined {
  let ast: ReturnType<typeof babelParse>;
  try {
    ast = babelParse(code, {
      sourceType: 'module',
      plugins: filename.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'],
    });
  } catch {
    return undefined;
  }
  const s = new MagicString(code);

  let vue = '__vueCsf_vue';
  while (code.includes(vue)) vue += '_';

  const compiled = new Set<ObjectExpression>();
  const compile = (component: ObjectExpression) => {
    if (compiled.has(component)) return;
    compiled.add(component);

    for (const member of component.properties) {
      if (member.type !== 'ObjectProperty' || keyOf(member) !== 'components') continue;
      if (member.value.type !== 'ObjectExpression') continue;
      for (const registered of member.value.properties) {
        if (registered.type === 'ObjectProperty' && registered.value.type === 'ObjectExpression') {
          compile(registered.value);
        }
      }
    }

    if (component.properties.some((member) => keyOf(member) === 'render')) return;
    const property = component.properties.find(
      (member): member is Positioned<ObjectProperty> =>
        member.type === 'ObjectProperty' && keyOf(member) === 'template'
    );
    if (!property) return;
    const source = code.slice(property.start, property.end).replace(/\s+/g, ' ');
    const excerpt = source.length > 80 ? `${source.slice(0, 77)}...` : source;
    const template = staticString(unwrap(property.value));
    if (template === undefined) {
      // With `'returned'`, the object may not be a component.
      if (components === 'csf') {
        onWarn?.(
          `a \`template\` that is not a static string was not compiled, so its component renders nothing without Vue's runtime compiler (\`runtimeCompiler: false\`): use a static string or a render function.\n  ${excerpt}`
        );
      }
      return;
    }

    const { code: render, errors } = compileTemplate({
      source: template,
      filename,
      id: filename,
      compilerOptions: { mode: 'function' },
    });
    if (errors.length > 0) {
      const messages = errors.map((error) => (typeof error === 'string' ? error : error.message));
      if (components === 'returned') {
        onWarn?.(`a \`template\` was left as written: ${messages.join(' ')}\n  ${excerpt}`);
        return;
      }
      throw new VueCsfError(
        filename,
        `could not compile a template: ${messages.join(' ')}\n${template}`
      );
    }
    s.overwrite(property.start, property.end, `render: ((Vue) => {\n${render}\n})(${vue})`);
  };

  const find = components === 'csf' ? csfComponents : returnedComponents;
  for (const component of find(ast.program)) compile(component);

  if (!s.hasChanged()) return undefined;
  s.prepend(`import * as ${vue} from 'vue';\n`);
  return {
    code: s.toString(),
    map: s.generateMap({ hires: true, source: filename, includeContent: true }),
  };
}
