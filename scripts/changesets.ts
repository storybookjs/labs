import { parseChangesetFile } from '@changesets/parse';

/** A changeset file narrowed to one package, and what's left for the other packages. */
export type SplitChangeset = {
  /** The changeset with only the package's release. */
  own: string;
  /** The changeset with the other packages' releases, or undefined when there are none. */
  rest: string | undefined;
};

/**
 * Splits a changeset into the given package's release and the other packages' releases.
 * Returns undefined when the changeset doesn't name the package.
 *
 * @example
 * splitChangeset("---\n'a': patch\nb: minor\n---\n\nFix it.\n", 'a')
 * // { own: "---\n'a': patch\n---\n\nFix it.\n", rest: "---\n'b': minor\n---\n\nFix it.\n" }
 */
export function splitChangeset(content: string, name: string): SplitChangeset | undefined {
  const { releases, summary } = parseChangesetFile(content);
  const own = releases.filter((release) => release.name === name);
  if (own.length === 0) return undefined;
  const rest = releases.filter((release) => release.name !== name);
  return {
    own: serializeChangeset(own, summary),
    rest: rest.length === 0 ? undefined : serializeChangeset(rest, summary),
  };
}

/**
 * Returns the body of the `## <version>` section of a changelog.
 */
export function getChangelogEntry(changelog: string, version: string): string {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) throw new Error(`The changelog has no entry for ${version}.`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join('\n')
    .trim();
}

/**
 * Turns a package name into a branch- and artifact-safe slug.
 *
 * @example
 * toSlug('@storybook/vite-plugin') // 'storybook-vite-plugin'
 */
export function toSlug(name: string): string {
  return name.replace(/^@/, '').replaceAll('/', '-');
}

/** Writes a changeset in the format `pnpm changeset` uses. */
function serializeChangeset(releases: { name: string; type: string }[], summary: string): string {
  const frontmatter = releases.map((release) => `'${release.name}': ${release.type}\n`).join('');
  return `---\n${frontmatter}---\n\n${summary}\n`;
}
