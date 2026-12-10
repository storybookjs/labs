import { isReferenceIdentifier, ScopeTracker, walk } from 'oxc-walker';
import { parseModule } from 'storybook/internal/csf-tools';

import { VueCsfError } from '../errors.ts';

// Node keys that hold TypeScript types: a name used there is not a reference to a value.
const TYPE_KEYS = new Set<unknown>([
  'typeAnnotation',
  'typeArguments',
  'typeParameters',
  'returnType',
  'superTypeArguments',
  'implements',
]);

export interface MetaReferencesOptions {
  /** The content of `<script setup>`. */
  content: string;
  lang?: string;
  /** Offsets of the meta call's argument in `content`. */
  argument: { start: number; end: number };
  filename: string;
  previewLocal: string;
}

/**
 * `preview.meta()` is a macro: its call is moved out of `setup()` to the module. Like
 * `defineProps()`, its argument cannot reference what `<script setup>` declares.
 */
export function checkMetaReferences(options: MetaReferencesOptions): void {
  const { content, lang = 'js', argument, filename, previewLocal } = options;
  const { program } = parseModule(content, `setup.${lang}`);

  // A first walk collects every declaration, including the ones written after the call.
  const scopes = new ScopeTracker({ preserveExitedScopes: true });
  walk(program, { scopeTracker: scopes });
  scopes.freeze();

  let setupScope: string | undefined;
  walk(program, {
    scopeTracker: scopes,
    enter(node, parent, { key }) {
      setupScope ??= scopes.getCurrentScope();
      if (
        TYPE_KEYS.has(key) ||
        node.type === 'TSTypeAliasDeclaration' ||
        node.type === 'TSInterfaceDeclaration'
      ) {
        this.skip();
        return;
      }
      if (node.start < argument.start || node.end > argument.end) return;
      if (node.type !== 'Identifier' && node.type !== 'JSXIdentifier') return;
      if (!isReferenceIdentifier(node, parent)) return;

      const declaration = scopes.getDeclaration(node.name);
      if (!declaration || declaration.type === 'Import' || declaration.scope !== setupScope) {
        return;
      }
      throw new VueCsfError(
        filename,
        `the argument of \`${previewLocal}.meta()\` cannot reference \`${node.name}\`, which is declared in \`<script setup>\`. The meta call is moved out of the component and runs once at module level, where \`<script setup>\` variables do not exist. Move \`${node.name}\` to a plain \`<script>\` block, or import it.`
      );
    },
  });
}
