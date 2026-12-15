import { sanitize } from 'storybook/internal/csf';

/**
 * The export name of a story without an `export-name`, from its `name`: the same rule as Svelte
 * CSF, e.g. `'With icon'` → `WithIcon`.
 */
export function storyNameToExportName(name: string): string {
  // A space before each capital, then core's id sanitizer, then PascalCase from the id parts.
  const id = sanitize(name.replace(/([A-Z])/g, ' $1').trim());
  return id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}
