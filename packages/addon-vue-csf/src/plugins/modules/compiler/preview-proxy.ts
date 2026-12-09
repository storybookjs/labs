/**
 * The preview proxy: a virtual module that re-exports the preview a stories file imports as its
 * default export. Core's static CSF parser only accepts `.meta()` on an import from a path ending
 * in `/preview`. The id carries the resolved preview id and the imported name.
 */
const PREFIX = 'virtual:vue-csf/';
const SUFFIX = '/preview';

export const PREVIEW_PROXY_FILTER: RegExp = /^virtual:vue-csf\/[\w-]+\/preview$/;
export const RESOLVED_PREVIEW_PROXY_FILTER: RegExp = /^\0virtual:vue-csf\/[\w-]+\/preview$/;

export function previewProxyId(resolvedId: string, imported: string): string {
  const payload = Buffer.from(JSON.stringify([resolvedId, imported])).toString('base64url');
  return `${PREFIX}${payload}${SUFFIX}`;
}

/** The code of the proxy module for a resolved proxy id (with or without the `\0` prefix). */
export function loadPreviewProxy(id: string): string {
  const payload = id.replace(/^\0/, '').slice(PREFIX.length, -SUFFIX.length);
  const [resolvedId, imported] = JSON.parse(Buffer.from(payload, 'base64url').toString()) as [
    string,
    string,
  ];
  const name = /^[A-Za-z_$][\w$]*$/.test(imported) ? imported : JSON.stringify(imported);
  return `export { ${name === 'default' ? 'default' : `${name} as default`} } from ${JSON.stringify(resolvedId)};\n`;
}
