import { StorybookError } from 'storybook/internal/server-errors';

import { type AddonErrorProps, storybookErrorProps } from '../shared/errors.ts';

/** Base of the errors the addon throws in Node: the compilers, the plugins and the preset. */
export class AddonVueCsfError extends StorybookError {
  constructor(props: AddonErrorProps) {
    const errorProps = storybookErrorProps(props);
    super(errorProps);
    // Rollup and Rolldown set `code` to 'PLUGIN_ERROR' on errors thrown in a plugin hook, which
    // would turn the Storybook error code into `SB_ADDON_VUE-CSF_PLUGIN_ERROR`.
    Object.defineProperty(this, 'code', {
      get: () => errorProps.code,
      set() {},
      enumerable: true,
    });
  }
}

/** Thrown when the addon's Vite plugins are missing or in the wrong order. */
export class VueCsfPluginOrderError extends AddonVueCsfError {
  constructor(message: string) {
    super({ name: 'VueCsfPluginOrderError', message });
  }
}

/** Thrown when the addon's `package.json` lacks an export it reads. */
export class VueCsfPackageExportError extends AddonVueCsfError {
  constructor(subpath: string) {
    super({ name: 'VueCsfPackageExportError', message: `the package has no "${subpath}" export` });
  }
}

/** Position in a stories file, as Rollup and Vite read it: `line` is 1-based, `column` 0-based. */
export interface VueCsfErrorPosition {
  line: number;
  column: number;
}

/** Thrown when a `.stories.vue` file breaks a rule of the format. */
export class VueCsfError extends AddonVueCsfError {
  readonly filename: string;
  /** Where the error is in the file, read by Vite to point its overlay at the line. */
  readonly loc?: VueCsfErrorPosition & { file: string };

  constructor(
    filename: string,
    message: string,
    options?: ErrorOptions & { loc?: VueCsfErrorPosition }
  ) {
    const { loc, ...errorOptions } = options ?? {};
    // `file:line:column`, with a 1-based column like editors and terminals expect.
    const place = loc ? `${filename}:${loc.line}:${loc.column + 1}` : filename;
    super({ name: 'VueCsfError', message: `${place}: ${message}`, cause: errorOptions.cause });
    this.filename = filename;
    if (loc) this.loc = { file: filename, line: loc.line, column: loc.column };
  }
}

/** Position of a Vue compiler location, whose column is 1-based. */
export function vuePosition(position: { line: number; column: number }): VueCsfErrorPosition {
  return { line: position.line, column: position.column - 1 };
}

/** Position of a Babel node parsed with the `startLine` and `startColumn` of its block. */
export function nodePosition(node: {
  loc?: { start: VueCsfErrorPosition } | null;
}): VueCsfErrorPosition | undefined {
  return node.loc ? { line: node.loc.start.line, column: node.loc.start.column } : undefined;
}

/**
 * Wraps the error of a Babel parse made with the `startLine` and `startColumn` of its block.
 *
 * @param describe Turns Babel's reason, e.g. `Unexpected token`, into the message.
 */
export function babelSyntaxError(
  filename: string,
  cause: unknown,
  describe: (reason: string) => string
): VueCsfError {
  const error = cause as { message?: unknown; loc?: VueCsfErrorPosition };
  // Babel ends its message with a position, which `loc` gives instead.
  const reason = String(error.message ?? cause).replace(/ \(\d+:\d+\)$/, '');
  return new VueCsfError(filename, describe(reason), {
    cause,
    loc: error.loc && { line: error.loc.line, column: error.loc.column },
  });
}
