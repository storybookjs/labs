import type {
  CallExpression,
  Expression,
  ImportDeclaration,
  Node,
  ObjectExpression,
  ObjectPattern,
  Statement,
} from '@babel/types';
import { babelParse, type SFCDescriptor, walk } from 'vue/compiler-sfc';

import { VueCsfError } from '../errors.ts';
import { checkMetaReferences } from './macro.ts';
import { propertyKey, staticString, staticStringArray, unwrapTs } from './static-values.ts';

/** The prefix of the names the addon generates in a stories file and its compiled module. */
export const RESERVED_PREFIX = '__vueCsf';

/** What tools read statically from the `preview.meta()` call of a `.stories.vue` file. */
export interface VueCsfMeta {
  /** Local name of the imported binding `.meta()` is called on (the user's preview). */
  previewLocal: string;
  /** Source of that import, as written. */
  previewSource: string;
  /** Name it is imported as: `default`, or the named export. */
  previewImported: string;
  /** Local name of the `Story` component taken from the meta call. */
  storyLocal: string;
  /** Local name of the `Template` component, when it is taken. */
  templateLocal?: string;
  title?: string;
  id?: string;
  tags: string[];
  /** `component`, when it is an imported binding: inlined into the compiled meta. */
  component?: { local: string; source: string; imported: string };
}

/** A range of the stories file's source, as offsets. */
export interface SourceRange {
  start: number;
  end: number;
}

/**
 * Where the meta statement (`const { Story } = preview.meta({…})`) is in the stories file's source,
 * for the transform that moves it out of `<script setup>`. Offsets are in the whole SFC source.
 */
export interface VueCsfMetaStatement extends SourceRange {
  /** The preview binding the call is made on (`preview` in `preview.type<…>().meta(…)`). */
  receiver: SourceRange;
  /** The destructuring pattern (`{ Story, Template: T }`), with its text as written. */
  pattern: SourceRange & { text: string };
  /** The values of the meta object's properties that have a static key, by key. */
  properties: Record<string, SourceRange>;
  /** The JSDoc comment above the statement, as written. */
  jsDoc?: string;
}

/** A value import of one of the script blocks. */
export interface VueCsfImport extends SourceRange {
  /** The import source, with its quotes. */
  source: SourceRange & { value: string };
  /** What is imported: `default`, `*` for a namespace, or the name of the export. */
  specifiers: { local: string; imported: string }[];
}

/** The meta statement's nodes, in the `<script setup>` content. */
export interface MetaStatementNodes {
  statement: Statement;
  call: CallExpression;
  receiver: Node;
  pattern: ObjectPattern;
  /** The meta object, without the TypeScript around it. */
  object: ObjectExpression;
}

/** Reads the script blocks of a stories file: the meta call and what tools need from it. */
export function readScript(
  descriptor: SFCDescriptor,
  filename: string
): {
  meta: VueCsfMeta;
  metaStatement: VueCsfMetaStatement;
  /** The names both script blocks import or declare at their top level. */
  bindings: Set<string>;
  imports: VueCsfImport[];
} {
  const { script, scriptSetup } = descriptor;
  if (!scriptSetup) {
    throw new VueCsfError(filename, 'a stories file needs a `<script setup>` block');
  }
  for (const lang of [script?.lang, scriptSetup.lang]) {
    if (lang && lang !== 'js' && lang !== 'ts') {
      throw new VueCsfError(
        filename,
        `\`lang="${lang}"\` is not supported in a stories file: write its scripts in JavaScript or with \`lang="ts"\``
      );
    }
  }
  const parse = (content: string, lang: string | undefined) =>
    babelParse(content, {
      sourceType: 'module',
      plugins: lang === 'ts' ? ['typescript'] : [],
    }).program.body;

  const scriptBody = script ? parse(script.content, script.lang) : [];
  checkPlainScript(scriptBody, filename);
  const setupBody = parse(scriptSetup.content, scriptSetup.lang);
  checkNoTopLevelAwait(setupBody, filename);
  const imports = [...scriptBody, ...setupBody].filter(
    (statement): statement is ImportDeclaration =>
      statement.type === 'ImportDeclaration' && statement.importKind !== 'type'
  );

  const setupDeclared = new Set(setupBody.flatMap(declaredValueNames));
  const { meta, statement } = findMeta(setupBody, imports, setupDeclared, filename);
  if (countMetaCalls([...scriptBody, ...setupBody], meta.previewLocal) > 1) {
    throw new VueCsfError(
      filename,
      `only one \`${meta.previewLocal}.meta()\` call is allowed per file`
    );
  }
  const [argument] = statement.call.arguments;
  checkMetaReferences({
    content: scriptSetup.content,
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
  checkGeneratedNames(meta, plainBindings, bindings, filename);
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

/** The meta call moves to the plain `<script>`, next to generated names: none may be taken. */
function checkGeneratedNames(
  meta: VueCsfMeta,
  plainBindings: ReadonlySet<string>,
  bindings: ReadonlySet<string>,
  filename: string
): void {
  const reserved = [...bindings].find((name) => name.startsWith(RESERVED_PREFIX));
  if (reserved) {
    throw new VueCsfError(
      filename,
      `\`${reserved}\` cannot be used: names starting with \`${RESERVED_PREFIX}\` are reserved for the code the addon generates`
    );
  }
  const taken = [meta.storyLocal, meta.templateLocal].find(
    (name) => name !== undefined && plainBindings.has(name)
  );
  if (taken) {
    throw new VueCsfError(
      filename,
      `\`${taken}\` is taken from the meta call and is also a name of the plain \`<script>\`, where the meta call runs. Rename one, e.g. \`const { Story: ${taken}Component } = ${meta.previewLocal}.meta({ … })\`.`
    );
  }
}

/** The value bindings a top-level statement declares (not imports, types or `declare`s). */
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

/**
 * A plain `<script>` holds state shared by the meta and the markup. Its named exports would become
 * exports of the stories module, which core would then expect to be stories.
 */
function checkPlainScript(body: Statement[], filename: string) {
  for (const statement of body) {
    const isValueExport =
      (statement.type === 'ExportNamedDeclaration' && statement.exportKind !== 'type') ||
      statement.type === 'ExportAllDeclaration';
    if (isValueExport) {
      throw new VueCsfError(
        filename,
        'the plain `<script>` of a stories file cannot export anything: its exports would become exports of the stories module, where only stories are allowed. Keep shared values local to the block; `<script setup>` and the template can use them.'
      );
    }
  }
}

/** The script runs once to read the stories, synchronously, so it cannot `await`. */
function checkNoTopLevelAwait(body: Statement[], filename: string) {
  const visit = (node: Node): boolean => {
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
      return false;
    }
    if (node.type === 'AwaitExpression') return true;
    if (node.type === 'ForOfStatement' && node.await) return true;
    for (const key of Object.keys(node) as (keyof Node)[]) {
      if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments') continue;
      const value = node[key] as unknown;
      const children = Array.isArray(value) ? value : [value];
      for (const child of children) {
        if (child && typeof (child as Node).type === 'string' && visit(child as Node)) return true;
      }
    }
    return false;
  };
  if (body.some(visit)) {
    throw new VueCsfError(
      filename,
      'top-level `await` is not supported in the `<script setup>` of a stories file: the script runs synchronously once to read the stories. Move the `await` into a loader, a `play` function or an event handler.'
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
 * The receiver of a `.meta()` call, skipping `.type<…>()` calls: `preview` in
 * `preview.type<T>().meta(…)`.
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

/** The number of `.meta()` calls on a binding, anywhere in the given statements. */
function countMetaCalls(body: Statement[], receiver: string): number {
  let count = 0;
  for (const statement of body) {
    walk(statement, {
      enter(node: Node) {
        if (metaCallReceiver(node) === receiver) count++;
      },
    });
  }
  return count;
}

function findMeta(
  body: Statement[],
  imports: ImportDeclaration[],
  setupDeclared: ReadonlySet<string>,
  filename: string
): { meta: VueCsfMeta; statement: MetaStatementNodes } {
  // The meta call is the top-level `const { Story } = x.meta(…)` on an imported `x`. Other
  // `.meta()` calls (e.g. of a schema library) are left alone.
  const found: {
    statement: Statement;
    call: CallExpression;
    pattern: ObjectPattern;
    receiver: string;
  }[] = [];
  let undestructured = false;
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
        undestructured = true;
      }
    }
  }

  if (found.length === 0) {
    throw new VueCsfError(
      filename,
      undestructured
        ? 'destructure `Story` from the meta call: `const { Story } = preview.meta({ … })`'
        : 'no `preview.meta()` call found. Call `.meta()` once at the top level of `<script setup>`, on the preview you import, and take `Story` from it: `const { Story } = preview.meta({ component: Button })`.'
    );
  }
  if (found.length > 1) {
    throw new VueCsfError(
      filename,
      'only one `preview.meta()` call that `Story` is taken from is allowed per file'
    );
  }
  const { statement, call, pattern, receiver } = found[0]!;
  if (statement.type === 'VariableDeclaration' && statement.kind !== 'const') {
    throw new VueCsfError(
      filename,
      'declare the meta call with `const`: `const { Story } = preview.meta({ … })`'
    );
  }
  if (statement.type === 'VariableDeclaration' && statement.declarations.length > 1) {
    throw new VueCsfError(
      filename,
      'declare the meta call on its own: `const { Story } = preview.meta({ … })`, without other variables in the same statement'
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
        'only `Story` and `Template` can be taken from the meta call: `const { Story, Template } = preview.meta({ … })`'
      );
    }
  }
  const previewImport = importOf(receiver, imports)!;
  const { story: storyLocal, template: templateLocal } = destructured(pattern);

  if (call.arguments.length > 1) {
    throw new VueCsfError(filename, '`preview.meta()` takes one argument: the meta object');
  }
  const [argument] = call.arguments;
  const input =
    argument && argument.type !== 'SpreadElement' && argument.type !== 'ArgumentPlaceholder'
      ? unwrapTs(argument as Expression)
      : undefined;
  if (input?.type !== 'ObjectExpression') {
    throw new VueCsfError(filename, 'the argument of `preview.meta()` must be an object literal');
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

/** The identifier `.meta()` is called on, skipping `.type<…>()` calls. */
function receiverNode(call: CallExpression): Node | undefined {
  if (call.callee.type !== 'MemberExpression') return undefined;
  let object: Node = call.callee.object;
  while (object.type === 'CallExpression' && object.callee.type === 'MemberExpression') {
    object = object.callee.object;
  }
  return object.type === 'Identifier' ? object : undefined;
}

/** Local names of `Story` and `Template` in `{ Story, Template: T }`. */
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
        'the `preview.meta()` object cannot use a spread (`...`): tools read its `title`, `tags` and `component` without running the file, and a spread could hide them. Write the properties out.'
      );
    }
    const key = property.computed ? staticString(property.key) : propertyKey(property);
    if (key === undefined) {
      if (!property.computed) continue;
      throw new VueCsfError(
        filename,
        'the `preview.meta()` object cannot use a computed key: tools read its `title`, `tags` and `component` without running the file, and a computed key could hide them. Write the key out.'
      );
    }
    if (key === 'includeStories' || key === 'excludeStories') {
      throw new VueCsfError(
        filename,
        `the meta \`${key}\` is not supported in a stories file: every <Story> is a story`
      );
    }
    if (!STATIC_META_KEYS.has(key)) continue;
    if (property.type !== 'ObjectProperty') {
      throw new VueCsfError(
        filename,
        `the meta \`${key}\` must be a plain value, not a method or an accessor`
      );
    }
    const value = unwrapTs(property.value as Expression);
    if (key === 'title' || key === 'id') {
      const text = staticString(value);
      if (text === undefined) {
        throw new VueCsfError(filename, `the meta \`${key}\` must be a string literal`);
      }
      meta[key] = text;
    } else if (key === 'tags') {
      const tags = staticStringArray(value);
      if (!tags) {
        throw new VueCsfError(filename, 'the meta `tags` must be an array of string literals');
      }
      meta.tags = tags;
    } else {
      if (value.type !== 'Identifier') {
        throw new VueCsfError(
          filename,
          'the meta `component` must be the name of a component: `component: Button`'
        );
      }
      const componentImport = importOf(value.name, imports);
      if (componentImport) meta.component = { local: value.name, ...componentImport };
    }
  }
}
