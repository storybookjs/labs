import { isReferenceIdentifier, ScopeTracker, walk } from 'oxc-walker';
import { parseModule } from 'storybook/internal/csf-tools';

import { VueCsfError } from '../errors.ts';

// AST keys that hold TypeScript types, whose names are not value references.
const TYPE_KEYS = new Set<unknown>([
  'typeAnnotation',
  'typeArguments',
  'typeParameters',
  'returnType',
  'superTypeArguments',
  'implements',
]);

/** Options of {@link checkMetaReferences}. */
export interface MetaReferencesOptions {
  /** Content of `<script setup>`. */
  content: string;
  /**
   * Lang of `<script setup>`.
   *
   * @default 'js'
   */
  lang?: string;
  /** Offsets of the meta call's argument in `content`. */
  argument: { start: number; end: number };
  filename: string;
  /** Local name of the preview import. */
  previewLocal: string;
}

/**
 * Throw when the `preview.meta()` argument references a `<script setup>` variable. Like `defineProps()`, the call is hoisted to module level.
 *
 * @example
 * ```ts
 * const title = 'Button';
 * const { Story } = preview.meta({ title }); // throws: `title` is declared in `<script setup>`
 * ```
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
      if (node.type !== 'Identifier') return;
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
