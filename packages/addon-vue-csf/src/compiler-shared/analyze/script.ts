import type {
  CallExpression,
  Expression,
  ImportDeclaration,
  Node,
  ObjectExpression,
  ObjectPattern,
  Statement,
} from '@babel/types';
import { babelParse, type SFCDescriptor, type SFCScriptBlock, walk } from 'vue/compiler-sfc';

import { babelSyntaxError, nodePosition, VueCsfError, vuePosition } from '../errors.ts';
import { checkMetaReferences } from './macro.ts';
import { propertyKey, staticString, staticStringArray, unwrapTs } from './static-values.ts';

/** Prefix of the names the addon generates, which user code cannot declare. */
export const RESERVED_PREFIX = '__vueCsf';

/** Static data of the `preview.meta()` call. */
export interface VueCsfMeta {
  /** Local name of the preview import, e.g. `preview`. */
  previewLocal: string;
  /** Module specifier of the preview import. */
  previewSource: string;
  /** Imported name of the preview: `default` or a named export. */
  previewImported: string;
  /** Local name of `Story`. */
  storyLocal: string;
  /** Local name of `Template`, when destructured. */
  templateLocal?: string;
  title?: string;
  id?: string;
  tags: string[];
  /** Set only when the component is imported. */
  component?: { local: string; source: string; imported: string };
}

/** Start and end offsets in the stories file. */
export interface SourceRange {
  start: number;
  end: number;
}

/** Location of the meta statement, with offsets in the whole SFC source. */
export interface VueCsfMetaStatement extends SourceRange {
  /** Preview identifier the call is made on. */
  receiver: SourceRange;
  /** Destructuring pattern, e.g. `{ Story, Template: T }`. */
  pattern: SourceRange & { text: string };
  /** Ranges of the meta property values with a static key. */
  properties: Record<string, SourceRange>;
  /** JSDoc comment above the statement. */
  jsDoc?: string;
}

/** Value import of a script block. */
export interface VueCsfImport extends SourceRange {
  /** Module specifier. Its range includes the quotes, its `value` does not. */
  source: SourceRange & { value: string };
  /** Value bindings. `imported` is `default`, `*` or the export name. */
  specifiers: { local: string; imported: string }[];
}

/** AST nodes of the meta statement in `<script setup>`. */
export interface MetaStatementNodes {
  statement: Statement;
  call: CallExpression;
  receiver: Node;
  pattern: ObjectPattern;
  /** Meta object literal, without TypeScript wrappers. */
  object: ObjectExpression;
}

/**
 * Read the meta call, imports and top-level bindings of both script blocks.
 *
 * @throws {VueCsfError} When a script rule is broken.
 */
export function readScript(
  descriptor: SFCDescriptor,
  filename: string
): {
  meta: VueCsfMeta;
  metaStatement: VueCsfMetaStatement;
  /** Top-level names of both script blocks. */
  bindings: Set<string>;
  imports: VueCsfImport[];
} {
  const { script, scriptSetup } = descriptor;
  if (!scriptSetup) {
    throw new VueCsfError(filename, 'a stories file needs a `<script setup>` block');
  }
  for (const block of [script, scriptSetup]) {
    const lang = block?.lang;
    if (lang && lang !== 'js' && lang !== 'ts') {
      throw new VueCsfError(
        filename,
        `\`lang="${lang}"\` is not supported in a stories file: write its scripts in JavaScript or with \`lang="ts"\``,
        { loc: vuePosition(block.loc.start) }
      );
    }
  }

  const scriptBody = script ? parseBlock(script, filename) : [];
  checkPlainScript(scriptBody, filename);
  const setupBody = parseBlock(scriptSetup, filename);
  checkNoTopLevelAwait(setupBody, filename);
  const imports = [...scriptBody, ...setupBody].filter(
    (statement): statement is ImportDeclaration =>
      statement.type === 'ImportDeclaration' && statement.importKind !== 'type'
  );

  const setupDeclared = new Set(setupBody.flatMap(declaredValueNames));
  const { meta, statement } = findMeta(setupBody, imports, setupDeclared, filename);
  const [, secondCall] = metaCalls([...scriptBody, ...setupBody], meta.previewLocal);
  if (secondCall) {
    throw new VueCsfError(
      filename,
      `only one \`${meta.previewLocal}.meta()\` call is allowed per file`,
      { loc: nodePosition(secondCall) }
    );
  }
  const [argument] = statement.call.arguments;
  checkMetaReferences({
    content: scriptSetup.content,
    start: scriptSetup.loc.start,
    lang: scriptSetup.lang,
    argument: { start: argument!.start!, end: argument!.end! },
    filename,
    previewLocal: meta.previewLocal,
  });

  const offset = scriptSetup.loc.start.offset;
  const range = (node: Node): SourceRange => ({
    start: offset + node.start!,
    end: offset + node.end!,
  });
  const importedNames = (body: Statement[]) =>
    imports
      .filter((declaration) => body.includes(declaration))
      .flatMap((declaration) => declaration.specifiers)
      .filter((specifier) => !('importKind' in specifier && specifier.importKind === 'type'))
      .map(({ local }) => local.name);
  const plainBindings = new Set([
    ...importedNames(scriptBody),
    ...scriptBody.flatMap(declaredValueNames),
  ]);
  const bindings = new Set([...plainBindings, ...importedNames(setupBody), ...setupDeclared]);
  checkGeneratedNames(meta, { plainBindings, bindings, scriptBody, setupBody }, filename);
  const importsOf = (body: Statement[], from: number): VueCsfImport[] =>
    imports
      .filter((declaration) => body.includes(declaration))
      .map((declaration) => ({
        start: from + declaration.start!,
        end: from + declaration.end!,
        source: {
          start: from + declaration.source.start!,
          end: from + declaration.source.end!,
          value: declaration.source.value,
        },
        specifiers: declaration.specifiers
          .filter((specifier) => !('importKind' in specifier && specifier.importKind === 'type'))
          .map((specifier) => ({
            local: specifier.local.name,
            imported:
              specifier.type === 'ImportDefaultSpecifier'
                ? 'default'
                : specifier.type === 'ImportNamespaceSpecifier'
                  ? '*'
                  : specifier.imported.type === 'Identifier'
                    ? specifier.imported.name
                    : specifier.imported.value,
          })),
      }));
  const jsDoc = statement.statement.leadingComments?.findLast(
    (comment) => comment.type === 'CommentBlock' && comment.value.startsWith('*')
  );
  return {
    meta,
    bindings,
    imports: [
      ...(script ? importsOf(scriptBody, script.loc.start.offset) : []),
      ...importsOf(setupBody, offset),
    ],
    metaStatement: {
      ...range(statement.statement),
      receiver: range(statement.receiver),
      pattern: {
        ...range(statement.pattern),
        text: scriptSetup.content.slice(statement.pattern.start!, statement.pattern.end!),
      },
      properties: Object.fromEntries(
        statement.object.properties.flatMap((property) => {
          if (property.type !== 'ObjectProperty') return [];
          const key = property.computed ? staticString(property.key) : propertyKey(property);
          return key === undefined ? [] : [[key, range(property.value)]];
        })
      ),
      ...(jsDoc && { jsDoc: `/*${jsDoc.value}*/` }),
    },
  };
}

/**
 * Throw when a script name clashes with generated code:
 * - a name starting with {@link RESERVED_PREFIX};
 * - a plain `<script>` name equal to the local `Story` or `Template`.
 */
function checkGeneratedNames(
  meta: VueCsfMeta,
  scripts: {
    plainBindings: ReadonlySet<string>;
    bindings: ReadonlySet<string>;
    scriptBody: Statement[];
    setupBody: Statement[];
  },
  filename: string
): void {
  const { plainBindings, bindings, scriptBody, setupBody } = scripts;
  const reserved = [...bindings].find((name) => name.startsWith(RESERVED_PREFIX));
  if (reserved) {
    throw new VueCsfError(
      filename,
      `\`${reserved}\` cannot be used: names starting with \`${RESERVED_PREFIX}\` are reserved for the code the addon generates`,
      { loc: declarationPosition(reserved, [...scriptBody, ...setupBody]) }
    );
  }
  const taken = [meta.storyLocal, meta.templateLocal].find(
    (name) => name !== undefined && plainBindings.has(name)
  );
  if (taken) {
    throw new VueCsfError(
      filename,
      `\`${taken}\` is taken from the meta call and is also a name of the plain \`<script>\`, where the meta call runs. Rename one, e.g. \`const { Story: ${taken}Component } = ${meta.previewLocal}.meta({ … })\`.`,
      { loc: declarationPosition(taken, scriptBody) }
    );
  }
}

/** Position of the first top-level statement that imports or declares `name`. */
function declarationPosition(name: string, body: Statement[]) {
  const statement = body.find((node) =>
    node.type === 'ImportDeclaration'
      ? node.specifiers.some((specifier) => specifier.local.name === name)
      : declaredValueNames(node).includes(name)
  );
  return statement && nodePosition(statement);
}

/** Parse a script block, with the positions of its nodes in the whole file. */
function parseBlock(block: SFCScriptBlock, filename: string): Statement[] {
  try {
    return babelParse(block.content, {
      sourceType: 'module',
      plugins: block.lang === 'ts' ? ['typescript'] : [],
      startLine: block.loc.start.line,
      startColumn: block.loc.start.column - 1,
      // Lines and columns are in the file, offsets stay in the block.
      startIndex: 0,
    }).program.body;
  } catch (cause) {
    const tag = block.setup ? '<script setup>' : '<script>';
    throw babelSyntaxError(
      filename,
      cause,
      (reason) => `the \`${tag}\` cannot be parsed: ${reason}`
    );
  }
}

/**
 * Value names declared by a top-level statement, excluding imports and types.
 *
 * @example
 * ```ts
 * export const { a, b: [c] } = value; // ['a', 'c']
 * ```
 */
export function declaredValueNames(statement: Statement): string[] {
  const target =
    statement.type === 'ExportNamedDeclaration' && statement.declaration
      ? statement.declaration
      : statement;
  if ('declare' in target && target.declare) return [];
  if (target.type === 'VariableDeclaration') {
    const names: string[] = [];
    const add = (node: Node | null | undefined) => {
      if (!node) return;
      if (node.type === 'Identifier') names.push(node.name);
      else if (node.type === 'ObjectPattern') {
        node.properties.forEach((property) =>
          add(property.type === 'RestElement' ? property.argument : (property.value as Node))
        );
      } else if (node.type === 'ArrayPattern') node.elements.forEach(add);
      else if (node.type === 'AssignmentPattern') add(node.left);
      else if (node.type === 'RestElement') add(node.argument);
    };
    target.declarations.forEach((declarator) => add(declarator.id));
    return names;
  }
  if (
    (target.type === 'FunctionDeclaration' ||
      target.type === 'ClassDeclaration' ||
      target.type === 'TSEnumDeclaration') &&
    target.id
  ) {
    return [target.id.name];
  }
  if (target.type === 'TSModuleDeclaration' && target.id.type === 'Identifier') {
    return [target.id.name];
  }
  return [];
}

/** Throw when the plain `<script>` exports a value, which Storybook would read as a story. */
function checkPlainScript(body: Statement[], filename: string) {
  for (const statement of body) {
    const isValueExport =
      (statement.type === 'ExportNamedDeclaration' && statement.exportKind !== 'type') ||
      statement.type === 'ExportAllDeclaration';
    if (isValueExport) {
      throw new VueCsfError(
        filename,
        'the plain `<script>` of a stories file cannot export anything: its exports would become exports of the stories module, where only stories are allowed. Keep shared values local to the block; `<script setup>` and the template can use them.',
        { loc: nodePosition(statement) }
      );
    }
  }
}

/** Throw on a top-level `await` or `for await` in `<script setup>`. */
function checkNoTopLevelAwait(body: Statement[], filename: string) {
  const visit = (node: Node): Node | undefined => {
    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'ObjectMethod' ||
      node.type === 'ClassMethod' ||
      node.type === 'ClassPrivateMethod' ||
      node.type === 'ClassDeclaration' ||
      node.type === 'ClassExpression'
    ) {
      return undefined;
    }
    if (node.type === 'AwaitExpression') return node;
    if (node.type === 'ForOfStatement' && node.await) return node;
    for (const key of Object.keys(node) as (keyof Node)[]) {
      if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments') continue;
      const value = node[key] as unknown;
      const children = Array.isArray(value) ? value : [value];
      for (const child of children) {
        const found =
          child && typeof (child as Node).type === 'string' ? visit(child as Node) : undefined;
        if (found) return found;
      }
    }
    return undefined;
  };
  const found = body.reduce<Node | undefined>((first, node) => first ?? visit(node), undefined);
  if (found) {
    throw new VueCsfError(
      filename,
      'top-level `await` is not supported in the `<script setup>` of a stories file: the script runs synchronously once to read the stories. Move the `await` into a loader, a `play` function or an event handler.',
      { loc: nodePosition(found) }
    );
  }
}

function importOf(local: string, imports: ImportDeclaration[]) {
  for (const declaration of imports) {
    for (const specifier of declaration.specifiers) {
      if (specifier.local.name !== local) continue;
      if (specifier.type === 'ImportNamespaceSpecifier') return undefined;
      // `import { type X }` has no runtime binding.
      if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') return undefined;
      const imported =
        specifier.type === 'ImportDefaultSpecifier'
          ? 'default'
          : specifier.imported.type === 'Identifier'
            ? specifier.imported.name
            : specifier.imported.value;
      return { source: declaration.source.value, imported };
    }
  }
  return undefined;
}

/**
 * Name of the identifier a `.meta()` call is made on, skipping `.type<…>()` calls.
 *
 * @example
 * ```ts
 * preview.type<Args>().meta({}); // 'preview'
 * ```
 */
export function metaCallReceiver(node: Node): string | undefined {
  if (node.type !== 'CallExpression') return undefined;
  const { callee } = node;
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.property.type !== 'Identifier' ||
    callee.property.name !== 'meta'
  ) {
    return undefined;
  }
  let object: Node = callee.object;
  while (
    object.type === 'CallExpression' &&
    object.arguments.length === 0 &&
    object.callee.type === 'MemberExpression' &&
    !object.callee.computed &&
    object.callee.property.type === 'Identifier' &&
    object.callee.property.name === 'type'
  ) {
    object = object.callee.object;
  }
  return object.type === 'Identifier' ? object.name : undefined;
}

/** The `.meta()` calls on a binding, at any depth. */
function metaCalls(body: Statement[], receiver: string): Node[] {
  const calls: Node[] = [];
  for (const statement of body) {
    walk(statement, {
      enter(node: Node) {
        if (metaCallReceiver(node) === receiver) calls.push(node);
      },
    });
  }
  return calls;
}

function findMeta(
  body: Statement[],
  imports: ImportDeclaration[],
  setupDeclared: ReadonlySet<string>,
  filename: string
): { meta: VueCsfMeta; statement: MetaStatementNodes } {
  // Only `.meta()` on an import counts, so a schema library's `.meta()` is ignored.
  const found: {
    statement: Statement;
    call: CallExpression;
    pattern: ObjectPattern;
    receiver: string;
  }[] = [];
  let undestructured: Node | undefined;
  for (const statement of body) {
    const candidates: { init: Expression; id?: Node }[] =
      statement.type === 'VariableDeclaration'
        ? statement.declarations.flatMap((declaration) =>
            declaration.init ? [{ init: declaration.init, id: declaration.id }] : []
          )
        : statement.type === 'ExpressionStatement'
          ? [{ init: statement.expression }]
          : [];
    for (const { init, id } of candidates) {
      const call = unwrapTs(init);
      const receiver = metaCallReceiver(call);
      // A `<script setup>` variable of the same name hides an import of the plain `<script>`.
      if (!receiver || setupDeclared.has(receiver) || !importOf(receiver, imports)) continue;
      if (id?.type === 'ObjectPattern' && destructured(id).story) {
        found.push({ statement, call: call as CallExpression, pattern: id, receiver });
      } else {
        undestructured ??= call;
      }
    }
  }

  if (found.length === 0) {
    throw new VueCsfError(
      filename,
      undestructured
        ? 'destructure `Story` from the meta call: `const { Story } = preview.meta({ … })`'
        : 'no `preview.meta()` call found. Call `.meta()` once at the top level of `<script setup>`, on the preview you import, and take `Story` from it: `const { Story } = preview.meta({ component: Button })`.',
      { loc: undestructured && nodePosition(undestructured) }
    );
  }
  if (found.length > 1) {
    throw new VueCsfError(
      filename,
      'only one `preview.meta()` call that `Story` is taken from is allowed per file',
      { loc: nodePosition(found[1]!.call) }
    );
  }
  const { statement, call, pattern, receiver } = found[0]!;
  if (statement.type === 'VariableDeclaration' && statement.kind !== 'const') {
    throw new VueCsfError(
      filename,
      'declare the meta call with `const`: `const { Story } = preview.meta({ … })`',
      { loc: nodePosition(statement) }
    );
  }
  if (statement.type === 'VariableDeclaration' && statement.declarations.length > 1) {
    throw new VueCsfError(
      filename,
      'declare the meta call on its own: `const { Story } = preview.meta({ … })`, without other variables in the same statement',
      { loc: nodePosition(statement) }
    );
  }
  for (const property of pattern.properties) {
    const key =
      property.type === 'ObjectProperty' &&
      !property.computed &&
      property.key.type === 'Identifier' &&
      property.value.type === 'Identifier'
        ? property.key.name
        : undefined;
    if (key !== 'Story' && key !== 'Template') {
      throw new VueCsfError(
        filename,
        'only `Story` and `Template` can be taken from the meta call: `const { Story, Template } = preview.meta({ … })`',
        { loc: nodePosition(property) }
      );
    }
  }
  const previewImport = importOf(receiver, imports)!;
  const { story: storyLocal, template: templateLocal } = destructured(pattern);

  if (call.arguments.length > 1) {
    throw new VueCsfError(filename, '`preview.meta()` takes one argument: the meta object', {
      loc: nodePosition(call.arguments[1]!),
    });
  }
  const [argument] = call.arguments;
  const input =
    argument && argument.type !== 'SpreadElement' && argument.type !== 'ArgumentPlaceholder'
      ? unwrapTs(argument as Expression)
      : undefined;
  if (input?.type !== 'ObjectExpression') {
    throw new VueCsfError(filename, 'the argument of `preview.meta()` must be an object literal', {
      loc: nodePosition(argument ?? call),
    });
  }

  const meta: VueCsfMeta = {
    previewLocal: receiver,
    previewSource: previewImport.source,
    previewImported: previewImport.imported,
    storyLocal: storyLocal!,
    templateLocal,
    tags: [],
  };
  readStaticMeta(input, meta, imports, filename);
  return {
    meta,
    statement: { statement, call, receiver: receiverNode(call)!, pattern, object: input },
  };
}

/** Identifier node `.meta()` is called on, skipping `.type<…>()` calls. */
function receiverNode(call: CallExpression): Node | undefined {
  if (call.callee.type !== 'MemberExpression') return undefined;
  let object: Node = call.callee.object;
  while (object.type === 'CallExpression' && object.callee.type === 'MemberExpression') {
    object = object.callee.object;
  }
  return object.type === 'Identifier' ? object : undefined;
}

/**
 * Local names of `Story` and `Template` in the meta call's destructuring pattern.
 *
 * @example
 * ```ts
 * const { Story, Template: T } = preview.meta({}); // { story: 'Story', template: 'T' }
 * ```
 */
export function destructured(pattern: ObjectPattern): { story?: string; template?: string } {
  const names: { story?: string; template?: string } = {};
  for (const property of pattern.properties) {
    if (
      property.type !== 'ObjectProperty' ||
      property.computed ||
      property.key.type !== 'Identifier' ||
      property.value.type !== 'Identifier'
    ) {
      continue;
    }
    if (property.key.name === 'Story') names.story = property.value.name;
    if (property.key.name === 'Template') names.template = property.value.name;
  }
  return names;
}

// Meta fields that tools read without running the file.
const STATIC_META_KEYS = new Set(['title', 'tags', 'component', 'id']);

function readStaticMeta(
  input: ObjectExpression,
  meta: VueCsfMeta,
  imports: ImportDeclaration[],
  filename: string
) {
  for (const property of input.properties) {
    if (property.type === 'SpreadElement') {
      throw new VueCsfError(
        filename,
        'the `preview.meta()` object cannot use a spread (`...`): tools read its `title`, `tags` and `component` without running the file, and a spread could hide them. Write the properties out.',
        { loc: nodePosition(property) }
      );
    }
    const key = property.computed ? staticString(property.key) : propertyKey(property);
    if (key === undefined) {
      if (!property.computed) continue;
      throw new VueCsfError(
        filename,
        'the `preview.meta()` object cannot use a computed key: tools read its `title`, `tags` and `component` without running the file, and a computed key could hide them. Write the key out.',
        { loc: nodePosition(property.key) }
      );
    }
    if (key === 'includeStories' || key === 'excludeStories') {
      throw new VueCsfError(
        filename,
        `the meta \`${key}\` is not supported in a stories file: every <Story> is a story`,
        { loc: nodePosition(property) }
      );
    }
    if (key === 'render') {
      throw new VueCsfError(
        filename,
        'the meta `render` is not supported in a stories file: write what every story renders in a `<Template>`',
        { loc: nodePosition(property) }
      );
    }
    if (!STATIC_META_KEYS.has(key)) continue;
    if (property.type !== 'ObjectProperty') {
      throw new VueCsfError(
        filename,
        `the meta \`${key}\` must be a plain value, not a method or an accessor`,
        { loc: nodePosition(property) }
      );
    }
    const value = unwrapTs(property.value as Expression);
    if (key === 'title' || key === 'id') {
      const text = staticString(value);
      if (text === undefined) {
        throw new VueCsfError(filename, `the meta \`${key}\` must be a string literal`, {
          loc: nodePosition(value),
        });
      }
      meta[key] = text;
    } else if (key === 'tags') {
      const tags = staticStringArray(value);
      if (!tags) {
        throw new VueCsfError(filename, 'the meta `tags` must be an array of string literals', {
          loc: nodePosition(value),
        });
      }
      meta.tags = tags;
    } else {
      if (value.type !== 'Identifier') {
        throw new VueCsfError(
          filename,
          'the meta `component` must be the name of a component: `component: Button`',
          { loc: nodePosition(value) }
        );
      }
      const componentImport = importOf(value.name, imports);
      if (componentImport) meta.component = { local: value.name, ...componentImport };
    }
  }
}
