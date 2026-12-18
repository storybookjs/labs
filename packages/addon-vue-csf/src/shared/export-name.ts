import { sanitize } from 'storybook/internal/csf';

/**
 * Derives the export name of a story from its `name`, like Svelte CSF.
 *
 * @example
 * ```ts
 * storyNameToExportName('With icon'); // 'WithIcon'
 * ```
 */
export function storyNameToExportName(name: string): string {
  // Split camelCase words, sanitize like a Storybook id, then join the parts in PascalCase.
  const id = sanitize(name.replace(/([A-Z])/g, ' $1').trim());
  return id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
