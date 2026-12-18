/**
 * Virtual module that re-exports the preview of a stories file as default. Needed because Storybook's static CSF parser only accepts `.meta()` on an import ending in `/preview`.
 */
const PREFIX = 'virtual:vue-csf/';
const SUFFIX = '/preview';

export const PREVIEW_PROXY_FILTER: RegExp = /^virtual:vue-csf\/[\w-]+\/preview$/;
export const RESOLVED_PREVIEW_PROXY_FILTER: RegExp = /^\0virtual:vue-csf\/[\w-]+\/preview$/;

export function previewProxyId(resolvedId: string, imported: string): string {
  const payload = Buffer.from(JSON.stringify([resolvedId, imported])).toString('base64url');
  return `${PREFIX}${payload}${SUFFIX}`;
}

/**
 * Returns the code of the preview proxy module for an id, with or without the `\0` prefix.
 *
 * @example
 * ```js
 * export { default } from "/project/.storybook/preview.ts";
 * ```
 */
export function loadPreviewProxy(id: string): string {
  const payload = id.replace(/^\0/, '').slice(PREFIX.length, -SUFFIX.length);
  const [resolvedId, imported] = JSON.parse(Buffer.from(payload, 'base64url').toString()) as [
    string,
    string,
  ];
  const name = /^[A-Za-z_$][\w$]*$/.test(imported) ? imported : JSON.stringify(imported);
  return `export { ${name === 'default' ? 'default' : `${name} as default`} } from ${JSON.stringify(resolvedId)};\n`;
}
