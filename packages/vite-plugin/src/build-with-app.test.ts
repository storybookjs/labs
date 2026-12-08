import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vite-plus/test';

import { assertStorybookOutputDir, resolveAppBuildOutputDir } from './build-with-app.ts';

const root = '/project';

describe('resolveAppBuildOutputDir', () => {
  it("nests Storybook under the app's output at the mount path", () => {
    expect(
      resolveAppBuildOutputDir({ root, outDir: 'dist', base: '/__storybook', buildWithApp: true })
    ).toBe('/project/dist/__storybook');
  });

  it('follows a custom app output directory and a nested mount path', () => {
    expect(
      resolveAppBuildOutputDir({
        root,
        outDir: '/var/www/app',
        base: '/docs/storybook',
        buildWithApp: {},
      })
    ).toBe('/var/www/app/docs/storybook');
  });

  it('resolves an explicit output directory against the project root', () => {
    expect(
      resolveAppBuildOutputDir({
        root,
        outDir: 'dist',
        base: '/',
        buildWithApp: { outputDir: '.nuxt/storybook' },
      })
    ).toBe('/project/.nuxt/storybook');
  });

  it('rejects a root mount, which would replace the app build', () => {
    expect(() =>
      resolveAppBuildOutputDir({ root, outDir: 'dist', base: '/', buildWithApp: true })
    ).toThrow(/`base` is '\/'/);
  });

  it.each(['dist', '.', '/', '/project/dist/'])(
    'rejects the output directory %j, which holds the app build',
    (outputDir) => {
      expect(() =>
        resolveAppBuildOutputDir({
          root,
          outDir: 'dist',
          base: '/__storybook',
          buildWithApp: { outputDir },
        })
      ).toThrow(/Storybook empties its output directory/);
    }
  );

  it.each(['/..', '/../src', '/storybook/../../src'])(
    "rejects the mount path %j, which leaves the app's output",
    (base) => {
      expect(() =>
        resolveAppBuildOutputDir({ root, outDir: 'dist', base, buildWithApp: true })
      ).toThrow(/leaves the app's output directory|Storybook empties its output directory/);
    }
  );

  it('accepts an output directory next to the app build', () => {
    expect(
      resolveAppBuildOutputDir({
        root,
        outDir: 'dist/client',
        base: '/__storybook',
        buildWithApp: { outputDir: 'dist/storybook' },
      })
    ).toBe('/project/dist/storybook');
  });
});

describe('assertStorybookOutputDir', () => {
  const directory = mkdtempSync(join(tmpdir(), 'storybook-vite-plugin-'));
  const outputDir = join(directory, 'out');

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true });
  });

  it('accepts a missing or empty directory', () => {
    expect(() => assertStorybookOutputDir(outputDir)).not.toThrow();
    mkdirSync(outputDir);
    expect(() => assertStorybookOutputDir(outputDir)).not.toThrow();
  });

  it('accepts a previous Storybook build', () => {
    mkdirSync(outputDir);
    writeFileSync(join(outputDir, 'iframe.html'), '');
    writeFileSync(join(outputDir, 'index.json'), '{}');
    expect(() => assertStorybookOutputDir(outputDir)).not.toThrow();
  });

  it('rejects a directory holding anything else, such as the app assets', () => {
    mkdirSync(outputDir);
    writeFileSync(join(outputDir, 'index-abc123.js'), '');
    expect(() => assertStorybookOutputDir(outputDir)).toThrow(/does not hold a previous Storybook/);
  });
});
