import { MagicString, parse as parseSfc } from 'vue/compiler-sfc';

import type { VueCsfAnalysis } from '../../../compiler-shared/analyze/index.ts';
import { VueCsfError } from '../../../compiler-shared/errors.ts';
import {
  ID,
  metaKey,
  RUNTIME_ID,
  type TransformVueCsfResult,
} from '../../shared/generated-code.ts';

export interface MoveVueCsfMetaOptions {
  /** The stories file's source, before `@vitejs/plugin-vue` compiles it. */
  code: string;
  /** The stories file's path. */
  filename: string;
  /** The static analysis of `code` (`analyzeVueCsf`). */
  analysis: VueCsfAnalysis;
  /** The import source of the preview proxy (`previewProxyId`). */
  previewProxyId: string;
  /** Where to import the runtime from; defaults to {@link RUNTIME_ID}. */
  runtimeId?: string;
}

/**
 * Moves the meta statement to the end of the plain `<script>` block, whose code Vue keeps at
 * module level. A block with the same `lang` is added when the file has none.
 *
 * `const { Story } = preview.meta({ … })` becomes
 *
 * ```js
 * const __vueCsf_meta = __vueCsf_preview.meta({ … });
 * const { Story } = __vueCsf_storyComponents(__vueCsf_meta, key);
 * ```
 */
export function moveVueCsfMeta(options: MoveVueCsfMetaOptions): TransformVueCsfResult {
  const { code, filename, analysis, previewProxyId, runtimeId = RUNTIME_ID } = options;
  const { descriptor } = parseSfc(code, { filename, ignoreEmpty: false });
  const { script, scriptSetup } = descriptor;
  if (!scriptSetup)
    throw new VueCsfError(filename, 'a stories file needs a `<script setup>` block');
  if (script?.src) {
    throw new VueCsfError(
      filename,
      'the plain `<script>` of a stories file cannot have a `src`: the meta call is moved into it'
    );
  }
  const { metaStatement: statement } = analysis;
  const s = new MagicString(code);

  const imports =
    `import ${ID.preview} from ${JSON.stringify(previewProxyId)};\n` +
    `import { storyComponents as ${ID.storyComponents} } from ${JSON.stringify(runtimeId)};\n`;
  const components = `const ${statement.pattern.text} = ${ID.storyComponents}(${ID.meta}, ${JSON.stringify(metaKey(filename))});`;

  s.overwrite(statement.pattern.start, statement.pattern.end, ID.meta);
  s.overwrite(statement.receiver.start, statement.receiver.end, ID.preview);
  if (script) {
    // After the plain script's own code, which the meta can use.
    s.appendLeft(script.loc.start.offset, `\n${imports}`);
    s.appendLeft(script.loc.end.offset, '\n');
    s.move(statement.start, statement.end, script.loc.end.offset);
    s.appendLeft(statement.end, `\n${components}\n`);
  } else {
    // A new block at the start of the file: Vue does not care where a block is.
    const lang = scriptSetup.lang ? ` lang="${scriptSetup.lang}"` : '';
    s.appendLeft(0, `<script${lang}>\n${imports}`);
    s.move(statement.start, statement.end, 0);
    s.appendLeft(statement.end, `\n${components}\n</script>\n`);
  }

  return {
    code: s.toString(),
    map: s.generateMap({ hires: true, source: filename, includeContent: true }),
  };
}
