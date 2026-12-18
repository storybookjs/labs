import type { Function as BabelFunction, Node, ObjectExpression, Program } from '@babel/types';
import { walk } from 'vue/compiler-sfc';

type Member = ObjectExpression['properties'][number];

export function keyOf(member: Member): string | undefined {
  if (member.type === 'SpreadElement' || member.computed) return undefined;
  if (member.key.type === 'Identifier') return member.key.name;
  return member.key.type === 'StringLiteral' ? member.key.value : undefined;
}

const WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression']);

function unwrap(node: Node | null | undefined): Node | undefined {
  let value = node ?? undefined;
  while (value && WRAPPERS.has(value.type)) value = (value as { expression: Node }).expression;
  return value;
}

function isFunction(node: Node): node is BabelFunction {
  return (
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'FunctionExpression' ||
    node.type === 'FunctionDeclaration' ||
    node.type === 'ObjectMethod'
  );
}

/** Returns the object literals a function returns, ignoring nested functions. */
function returnedObjects(fn: BabelFunction): ObjectExpression[] {
  const body = unwrap(fn.body);
  if (body?.type === 'ObjectExpression') return [body];
  const objects: ObjectExpression[] = [];
  walk(fn.body, {
    enter(node: Node) {
      if (isFunction(node)) return this.skip();
      const value = node.type === 'ReturnStatement' ? unwrap(node.argument) : undefined;
      if (value?.type === 'ObjectExpression') objects.push(value);
    },
  });
  return objects;
}

/** Returns the object literals returned by any function of the module. */
export function returnedComponents(program: Program): ObjectExpression[] {
  const objects: ObjectExpression[] = [];
  walk(program, {
    enter(node: Node) {
      if (isFunction(node)) objects.push(...returnedObjects(node));
    },
  });
  return objects;
}

const ANNOTATION_CALLS = new Set(['meta', 'story', 'extend', 'definePreview']);

/**
 * Returns the object literals returned by CSF `render` and `decorators`, found in:
 *
 * - the first argument of `meta()`, `story()`, `extend()` and `definePreview()`;
 * - the default and named exports;
 * - the exported `decorators` of a preview file;
 * - `Story.render = …` and `Story.decorators = …`;
 * - exported story functions, when the default export is a meta object.
 */
export function csfComponents(program: Program): ObjectExpression[] {
  const declarations = new Map<string, Node>();
  const exported: Node[] = [];
  let defaultExport: Node | undefined;
  let previewDecorators: Node | null | undefined;

  const declare = (statement: Node) => {
    if (statement.type === 'FunctionDeclaration' && statement.id) {
      declarations.set(statement.id.name, statement);
    }
    if (statement.type !== 'VariableDeclaration') return;
    for (const { id, init } of statement.declarations) {
      if (id.type === 'Identifier' && init) declarations.set(id.name, init);
    }
  };

  for (const statement of program.body) {
    declare(statement);
    if (statement.type === 'ExportDefaultDeclaration') defaultExport = statement.declaration;
    if (statement.type !== 'ExportNamedDeclaration' || !statement.declaration) continue;
    declare(statement.declaration);
    if (statement.declaration.type === 'FunctionDeclaration') exported.push(statement.declaration);
    if (statement.declaration.type !== 'VariableDeclaration') continue;
    for (const { id, init } of statement.declaration.declarations) {
      if (id.type === 'Identifier' && id.name === 'decorators') previewDecorators = init;
      else if (init) exported.push(init);
    }
  }

  const functions = new Set<BabelFunction>();

  /** Follows identifiers and `Template.bind({})` calls to their declared value. */
  function resolve(node: Node | null | undefined, seen = new Set<Node>()): Node | undefined {
    const value = unwrap(node);
    if (!value || seen.has(value)) return undefined;
    seen.add(value);
    if (value.type === 'Identifier') return resolve(declarations.get(value.name), seen);
    if (
      value.type === 'CallExpression' &&
      value.callee.type === 'MemberExpression' &&
      value.callee.property.type === 'Identifier' &&
      value.callee.property.name === 'bind'
    ) {
      return resolve(value.callee.object, seen);
    }
    return value;
  }

  function render(node: Node | null | undefined) {
    const value = resolve(node);
    if (value && isFunction(value)) functions.add(value);
  }

  function decorators(node: Node | null | undefined) {
    const value = resolve(node);
    if (value?.type !== 'ArrayExpression') return render(value);
    for (const element of value.elements) render(element);
  }

  function annotations(node: Node | null | undefined) {
    const value = resolve(node);
    if (value?.type !== 'ObjectExpression') return;
    for (const member of value.properties) {
      const key = keyOf(member);
      if (member.type === 'ObjectMethod' && key === 'render') functions.add(member);
      if (member.type !== 'ObjectProperty') continue;
      if (key === 'render') render(member.value);
      if (key === 'decorators') decorators(member.value);
    }
  }

  decorators(previewDecorators);
  const meta = resolve(defaultExport);
  annotations(meta);
  for (const value of exported) {
    annotations(value);
    // A story function, only in a module whose default export is a meta.
    if (meta?.type === 'ObjectExpression') render(value);
  }

  walk(program, {
    enter(node: Node) {
      if (node.type === 'CallExpression') {
        const callee = node.callee.type === 'MemberExpression' ? node.callee.property : node.callee;
        if (callee.type === 'Identifier' && ANNOTATION_CALLS.has(callee.name)) {
          annotations(node.arguments[0]);
        }
      }
      if (node.type !== 'AssignmentExpression' || node.left.type !== 'MemberExpression') return;
      const { property, computed } = node.left;
      if (computed || property.type !== 'Identifier') return;
      if (property.name === 'render') render(node.right);
      if (property.name === 'decorators') decorators(node.right);
    },
  });

  return [...functions].flatMap(returnedObjects);
}
