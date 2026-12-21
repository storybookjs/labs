import type {
  Function as BabelFunction,
  Identifier,
  Node,
  ObjectExpression,
  Program,
} from '@babel/types';
import {
  extractIdentifiers,
  isFunctionType,
  unwrapTSNode,
  walkBlockDeclarations,
  walkFunctionParams,
} from '@vue/compiler-dom';
import { walk } from 'vue/compiler-sfc';

import { ID } from '../../shared/generated-code.ts';

type Member = ObjectExpression['properties'][number];

export function keyOf(member: Member): string | undefined {
  if (member.type === 'SpreadElement' || member.computed) return undefined;
  if (member.key.type === 'Identifier') return member.key.name;
  return member.key.type === 'StringLiteral' ? member.key.value : undefined;
}

export function unwrap(node: Node | null | undefined): Node | undefined {
  return node ? (unwrapTSNode(node) as Node) : undefined;
}

function nameOf(node: Node): string | undefined {
  if (node.type === 'Identifier') return node.name;
  return node.type === 'StringLiteral' ? node.value : undefined;
}

/** Returns the name of `object.name` and `object['name']`. */
function memberName(node: Node): { object: Node; name: string } | undefined {
  if (node.type !== 'MemberExpression') return undefined;
  const name = node.computed ? nameOf(node.property) : (node.property as Identifier).name;
  return name === undefined ? undefined : { object: node.object, name };
}

/** Returns the object literals a component expression can evaluate to: `{}`, `defineComponent({})`, both branches of `a ? {} : {}`. */
function componentObjects(node: Node | null | undefined): ObjectExpression[] {
  const value = unwrap(node);
  if (value?.type === 'ObjectExpression') return [value];
  if (value?.type === 'ConditionalExpression') {
    return [...componentObjects(value.consequent), ...componentObjects(value.alternate)];
  }
  if (value?.type === 'LogicalExpression') {
    return [...componentObjects(value.left), ...componentObjects(value.right)];
  }
  if (value?.type !== 'CallExpression') return [];
  const callee = value.callee.type === 'Identifier' ? value.callee.name : undefined;
  const isDefine =
    callee === 'defineComponent' || memberName(value.callee)?.name === 'defineComponent';
  return isDefine ? componentObjects(value.arguments[0]) : [];
}

/** Returns the object literals a function returns, ignoring nested functions. */
function returnedObjects(fn: BabelFunction): ObjectExpression[] {
  // `TSDeclareMethod`, an overload signature, has no body.
  if (!fn.body) return [];
  if (fn.body.type !== 'BlockStatement') return componentObjects(fn.body);
  const objects: ObjectExpression[] = [];
  walk(fn.body, {
    enter(node: Node) {
      if (isFunctionType(node)) return this.skip();
      if (node.type === 'ReturnStatement') objects.push(...componentObjects(node.argument));
    },
  });
  return objects;
}

/** Returns the object literals returned by any function of the module. */
export function returnedComponents(program: Program): ObjectExpression[] {
  const objects: ObjectExpression[] = [];
  walk(program, {
    enter(node: Node) {
      if (isFunctionType(node)) objects.push(...returnedObjects(node));
    },
  });
  return objects;
}

interface Scope {
  start: number;
  end: number;
  /** Declared names and their value; `undefined` for parameters and destructured names. */
  names: Map<string, Node | undefined>;
}

type Positioned = Node & { start: number; end: number };

/** Collects the scopes of the module, to resolve an identifier to the value it is declared with. */
function collectScopes(program: Program): Scope[] {
  const scopes: Scope[] = [];
  const scopeOf = (node: Node) => {
    const { start, end } = node as Positioned;
    const names = new Map<string, Node | undefined>();
    scopes.push({ start, end, names });
    return names;
  };
  const declareAll = (names: Map<string, Node | undefined>, pattern: Node | null | undefined) => {
    if (!pattern) return;
    const ids =
      pattern.type === 'VariableDeclaration' ? pattern.declarations.map(({ id }) => id) : [pattern];
    for (const id of ids)
      for (const name of extractIdentifiers(id)) names.set(name.name, undefined);
  };
  // Names declared with a value: `const name = value` and `function name() {}`.
  const declareValues = (names: Map<string, Node | undefined>, statement: Node) => {
    const declaration =
      statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
    if (declaration?.type === 'FunctionDeclaration' && declaration.id) {
      names.set(declaration.id.name, declaration);
    }
    if (declaration?.type !== 'VariableDeclaration') return;
    for (const { id, init } of declaration.declarations) {
      if (id.type === 'Identifier') names.set(id.name, init ?? undefined);
      else declareAll(names, id);
    }
  };

  walk(program, {
    enter(node: Node) {
      if (node.type === 'Program' || node.type === 'BlockStatement') {
        const names = scopeOf(node);
        walkBlockDeclarations(node, (id) => names.set(id.name, undefined));
        for (const statement of node.body) declareValues(names, statement);
      } else if (node.type === 'SwitchStatement') {
        const names = scopeOf(node);
        for (const branch of node.cases) {
          walkBlockDeclarations(branch, (id) => names.set(id.name, undefined));
          for (const statement of branch.consequent) declareValues(names, statement);
        }
      } else if (node.type === 'ForStatement') {
        declareAll(scopeOf(node), node.init);
      } else if (node.type === 'ForInStatement' || node.type === 'ForOfStatement') {
        declareAll(scopeOf(node), node.left);
      } else if (node.type === 'CatchClause') {
        declareAll(scopeOf(node), node.param);
      } else if (isFunctionType(node)) {
        const names = scopeOf(node);
        walkFunctionParams(node, (id) => names.set(id.name, undefined));
      }
    },
  });
  return scopes;
}

const ANNOTATION_CALLS = new Set(['meta', 'story', 'extend', 'definePreview']);
// In development, the template's render function reads the bindings of `<script setup>` from `$setup`, the object `setup()` returns as `__returned__`.
const SETUP_BINDINGS = '$setup';
const SETUP_RETURNED = '__returned__';

/**
 * Returns the object literals returned by CSF `render` and `decorators`, found in:
 *
 * - the first argument of `meta()`, `story()`, `extend()` and `definePreview()`;
 * - the default and named exports;
 * - the exported `decorators` of a preview file;
 * - `Story.render = …` and `Story.decorators = …`;
 * - exported story functions, when the default export is a meta object;
 * - the props of the `<Story>` components of a compiled `.stories.vue` file.
 */
export function csfComponents(program: Program): ObjectExpression[] {
  const scopes = collectScopes(program);
  const declarationOf = (name: string, at?: number) => {
    // Scopes nest, so the innermost scope around `at` that declares `name` is the one that starts last.
    let found: Scope | undefined;
    for (const scope of scopes) {
      if (!scope.names.has(name)) continue;
      if (at !== undefined && (at < scope.start || at > scope.end)) continue;
      if (!found || scope.start >= found.start) found = scope;
    }
    return found && { value: found.names.get(name) };
  };

  const exported: Node[] = [];
  let defaultExport: Node | undefined;
  let previewDecorators: Node | null | undefined;
  for (const statement of program.body) {
    if (statement.type === 'ExportDefaultDeclaration') defaultExport = statement.declaration;
    if (statement.type !== 'ExportNamedDeclaration' || !statement.declaration) continue;
    if (statement.declaration.type === 'FunctionDeclaration') exported.push(statement.declaration);
    if (statement.declaration.type !== 'VariableDeclaration') continue;
    for (const { id, init } of statement.declaration.declarations) {
      if (id.type === 'Identifier' && id.name === 'decorators') previewDecorators = init;
      else if (init) exported.push(init);
    }
  }

  /**
   * Returns the values an expression can evaluate to, following identifiers, `$setup.name`, `object.key`, `Template.bind({})`, `_unref()`, and both sides of `?:`, `||` and `??`.
   */
  function resolve(node: Node | null | undefined, path = new Set<Node>()): Node[] {
    const value = unwrap(node);
    if (!value || path.has(value)) return [];
    path.add(value);
    try {
      return valuesOf(value, path);
    } finally {
      path.delete(value);
    }
  }

  function valuesOf(value: Node, path: Set<Node>): Node[] {
    if (value.type === 'Identifier') {
      const declared = declarationOf(value.name, (value as Positioned).start)?.value;
      if (declared || value.name !== SETUP_BINDINGS) return resolve(declared, path);
      return resolve(declarationOf(SETUP_RETURNED)?.value, path);
    }
    if (value.type === 'ConditionalExpression') {
      return [...resolve(value.consequent, path), ...resolve(value.alternate, path)];
    }
    if (value.type === 'LogicalExpression') {
      return [...resolve(value.left, path), ...resolve(value.right, path)];
    }
    const member = memberName(value);
    if (member) {
      return resolve(member.object, path).flatMap((object) => {
        if (object.type !== 'ObjectExpression') return [];
        const property = object.properties.findLast((entry) => keyOf(entry) === member.name);
        if (property?.type === 'ObjectMethod') return [property];
        return property?.type === 'ObjectProperty' ? resolve(property.value, path) : [];
      });
    }
    if (value.type === 'CallExpression') {
      const callee = memberName(value.callee);
      if (callee?.name === 'bind') return resolve(callee.object, path);
      if (value.callee.type === 'Identifier' && value.callee.name === '_unref') {
        return resolve(value.arguments[0], path);
      }
    }
    return [value];
  }

  const functions = new Set<BabelFunction>();

  function render(node: Node | null | undefined) {
    for (const value of resolve(node)) if (isFunctionType(value)) functions.add(value);
  }

  // `visited` stops cyclic spreads: `const a = [...b]; const b = [...a];`.
  function decorators(node: Node | null | undefined, visited = new Set<Node>()) {
    for (const value of resolve(node)) {
      if (visited.has(value)) continue;
      visited.add(value);
      if (value.type !== 'ArrayExpression') {
        render(value);
        continue;
      }
      for (const element of value.elements) {
        if (element?.type === 'SpreadElement') decorators(element.argument, visited);
        else render(element);
      }
    }
  }

  function annotations(
    node: Node | null | undefined,
    keys = ['render', 'decorators'],
    visited = new Set<Node>()
  ) {
    for (const value of resolve(node)) {
      if (value.type !== 'ObjectExpression' || visited.has(value)) continue;
      visited.add(value);
      for (const member of value.properties) {
        if (member.type === 'SpreadElement') {
          annotations(member.argument, keys, visited);
          continue;
        }
        const key = keyOf(member);
        if (!key || !keys.includes(key)) continue;
        if (member.type === 'ObjectMethod') {
          if (key === 'render') functions.add(member);
        } else if (key === 'render') render(member.value);
        else decorators(member.value);
      }
    }
  }

  // `const { Story } = __vueCsf_storyComponents(…)`, written by the meta plugin.
  const storyComponents = new Set<string>();
  walk(program, {
    enter(node: Node) {
      if (node.type !== 'VariableDeclarator' || node.id.type !== 'ObjectPattern') return;
      const init = unwrap(node.init);
      if (init?.type !== 'CallExpression' || init.callee.type !== 'Identifier') return;
      if (init.callee.name !== ID.storyComponents) return;
      for (const property of node.id.properties) {
        if (property.type !== 'ObjectProperty' || keyOf(property) !== 'Story') continue;
        if (property.value.type === 'Identifier') storyComponents.add(property.value.name);
      }
    },
  });
  /** Whether a vnode's type is a `<Story>`: `Story`, `_unref(Story)` or `$setup["Story"]`. */
  const isStoryComponent = (node: Node | undefined): boolean => {
    const value = unwrap(node);
    if (value?.type === 'Identifier') return storyComponents.has(value.name);
    if (value?.type === 'CallExpression' && value.callee.type === 'Identifier') {
      return value.callee.name === '_unref' && isStoryComponent(value.arguments[0] as Node);
    }
    const member = value && memberName(value);
    return (
      member?.object.type === 'Identifier' &&
      member.object.name === SETUP_BINDINGS &&
      storyComponents.has(member.name)
    );
  };

  decorators(previewDecorators);
  const meta = resolve(defaultExport);
  annotations(defaultExport);
  for (const value of exported) {
    annotations(value);
    // A story function, only in a module whose default export is a meta.
    if (meta.some((node) => node.type === 'ObjectExpression')) render(value);
  }

  walk(program, {
    enter(node: Node) {
      if (node.type === 'CallExpression') {
        const callee = node.callee.type === 'MemberExpression' ? node.callee.property : node.callee;
        if (callee.type === 'Identifier' && ANNOTATION_CALLS.has(callee.name)) {
          annotations(node.arguments[0]);
        }
        // The props of a `<Story>` vnode; the runtime replaces its `render`.
        if (storyComponents.size > 0 && isStoryComponent(node.arguments[0] as Node)) {
          annotations(node.arguments[1], ['decorators']);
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
