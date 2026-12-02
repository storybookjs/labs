import { describe, expect, it } from 'vite-plus/test';
import { getChangelogEntry, splitChangeset, toSlug } from './changesets.ts';

describe('splitChangeset', () => {
  it.each([
    {
      name: 'only the package',
      input: "---\n'a': patch\n---\n\nFix it.\n",
      expected: { own: "---\n'a': patch\n---\n\nFix it.\n", rest: undefined },
    },
    {
      name: 'the package and others, with every quoting style',
      input: `---\n'a': patch\n"@scope/b": minor\nc: patch\n---\n\nFix it.\n`,
      expected: {
        own: "---\n'a': patch\n---\n\nFix it.\n",
        rest: "---\n'@scope/b': minor\n'c': patch\n---\n\nFix it.\n",
      },
    },
    {
      name: 'YAML comments',
      input: "---\n# Both packages.\n'a': patch # the fix\n'b': minor\n---\n\nFix it.\n",
      expected: {
        own: "---\n'a': patch\n---\n\nFix it.\n",
        rest: "---\n'b': minor\n---\n\nFix it.\n",
      },
    },
    {
      name: 'a multi-paragraph summary',
      input: "---\n'a': minor\n'b': patch\n---\n\nAdd it.\n\n## Usage\n\n- one\n",
      expected: {
        own: "---\n'a': minor\n---\n\nAdd it.\n\n## Usage\n\n- one\n",
        rest: "---\n'b': patch\n---\n\nAdd it.\n\n## Usage\n\n- one\n",
      },
    },
  ])('splits a changeset with $name', ({ input, expected }) => {
    expect(splitChangeset(input, 'a')).toEqual(expected);
  });

  it.each([
    { name: 'other packages only', input: "---\n'b': patch\n---\n\nFix it.\n" },
    { name: 'an empty changeset', input: '---\n---\n\nDocs only.\n' },
  ])('returns undefined for $name', ({ input }) => {
    expect(splitChangeset(input, 'a')).toBeUndefined();
  });

  it('throws on an invalid changeset', () => {
    expect(() => splitChangeset("---\n'a': huge\n---\n\nFix it.\n", 'a')).toThrow(
      /invalid version type "huge"/
    );
  });
});

describe('getChangelogEntry', () => {
  const CHANGELOG = `# a

## 0.2.0

### Minor Changes

- Add it.

  ## Usage

## 0.1.0

### Patch Changes

- Fix it.
`;

  it.each([
    { version: '0.2.0', expected: '### Minor Changes\n\n- Add it.\n\n  ## Usage' },
    { version: '0.1.0', expected: '### Patch Changes\n\n- Fix it.' },
  ])('returns the $version entry', ({ version, expected }) => {
    expect(getChangelogEntry(CHANGELOG, version)).toBe(expected);
  });

  it('throws when the version has no entry', () => {
    expect(() => getChangelogEntry(CHANGELOG, '0.3.0')).toThrowErrorMatchingInlineSnapshot(
      `[Error: The changelog has no entry for 0.3.0.]`
    );
  });
});

describe('toSlug', () => {
  it.each([
    { input: '@storybook/vite-plugin', expected: 'storybook-vite-plugin' },
    { input: 'vitest-plugin-sveltekit', expected: 'vitest-plugin-sveltekit' },
  ])('$input → $expected', ({ input, expected }) => {
    expect(toSlug(input)).toBe(expected);
  });
});
