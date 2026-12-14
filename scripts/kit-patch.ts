import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const USAGE = `Builds the SvelteKit patch that vitest-plugin-sveltekit needs, for one published Kit version.

Usage:
  node scripts/kit-patch.ts <kit-version> --kit-repo <dir> [options]

Options:
  --kit-repo <dir>   A clone of sveltejs/kit (or a fork) that has both branches. Default: $KIT_REPO.
  --remote-client-env <ref>
                     PR A, sveltejs/kit#17742. Default: origin/remote-client-env.
  --with-request-event <ref>
                     PR B, sveltejs/kit#17741. Default: origin/with-request-event.
  --upstream <ref>   The upstream branch the PRs target. Default: upstream/main.
  --also <version>   Also check that the patch applies to this Kit version. Repeatable.
  --out <file>       Default: patches/@sveltejs__kit@<kit-version>.patch in this repository.

It does not fetch: run \`git fetch\` in the Kit clone first.`;

/** The upstream PRs in the patch, in the order they are applied. */
const PRS = [
  { option: 'remote-client-env', name: 'PR A', url: 'https://github.com/sveltejs/kit/pull/17742' },
  { option: 'with-request-event', name: 'PR B', url: 'https://github.com/sveltejs/kit/pull/17741' },
] as const;

/** Where the published package lives in the Kit repository. */
const KIT_PACKAGE_DIR = 'packages/kit';
const ROOT_DIR = join(import.meta.dirname, '..');

/** Git reads no user or system config, as in `pnpm patch-commit`, so the output is predictable. */
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' };

class Failure extends Error {}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'kit-repo': { type: 'string', default: process.env.KIT_REPO },
      'remote-client-env': { type: 'string', default: 'origin/remote-client-env' },
      'with-request-event': { type: 'string', default: 'origin/with-request-event' },
      upstream: { type: 'string', default: 'upstream/main' },
      also: { type: 'string', multiple: true, default: [] },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const [version] = positionals;
  const repo = values['kit-repo'];
  if (positionals.length !== 1 || !version || !repo) {
    throw new Failure(`Give one Kit version and --kit-repo.\n\n${USAGE}`);
  }
  const out = resolve(values.out ?? join(ROOT_DIR, 'patches', `@sveltejs__kit@${version}.patch`));

  const work = mkdtempSync(join(tmpdir(), 'kit-patch-'));
  const original = unpack(version, work);
  const patched = join(work, 'patched');
  cpSync(original, patched, { recursive: true });
  const files = packageFiles(original);

  const applied = PRS.map((pr) => {
    const ref = values[pr.option];
    const head = git(repo, ['rev-parse', '--verify', `${ref}^{commit}`]).trim();
    const base = git(repo, ['merge-base', head, values.upstream]).trim();
    const what = `${pr.name} (${ref} at ${head.slice(0, 12)})`;
    const manifestChanged = applyManifest(repo, base, head, patched, what);
    const diff = git(repo, [
      'diff',
      '--no-color',
      '--no-ext-diff',
      `--relative=${KIT_PACKAGE_DIR}`,
      base,
      head,
      '--',
      ...files,
    ]);
    if (!diff.trim() && !manifestChanged) {
      throw new Failure(`${what} changes no published file of @sveltejs/kit.`);
    }
    if (diff.trim()) {
      const diffFile = join(work, `${pr.option}.diff`);
      writeFileSync(diffFile, diff);
      apply(diffFile, patched, what, work);
    }
    return { ...pr, ref, head, base };
  });

  const header = [
    `This patch is sveltejs/kit PR A and PR B, applied to the published @sveltejs/kit@${version}.`,
    `It is for vitest-plugin-sveltekit. Delete it when SvelteKit releases these changes.`,
    `Made by scripts/kit-patch.ts in https://github.com/storybookjs/labs. Each PR is its diff`,
    `against its merge base with ${values.upstream}:`,
    ...applied.map(
      ({ name, url, option, head, base }) =>
        `- ${name}: ${url}, branch ${option} at ${head.slice(0, 12)} (merge base ${base.slice(0, 12)})`
    ),
    '',
    '',
  ].join('\n');
  const patch = diffFolders(work, relative(work, original), relative(work, patched));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, header + patch);

  for (const other of values.also) {
    const dir = unpack(other, work);
    apply(out, dir, `the patch on @sveltejs/kit@${other}`, work);
  }

  const changed = [...patch.matchAll(/^diff --git a\/(\S+)/gm)].map((match) => match[1]);
  console.log(`Wrote ${relative(process.cwd(), out)} (${changed.length} files):`);
  for (const file of changed) console.log(`  ${file}`);
  if (values.also.length > 0) console.log(`It also applies to ${values.also.join(', ')}.`);
  rmSync(work, { recursive: true, force: true });
}

/** Unpacks the published package into `<work>/<version>` and returns that folder. */
function unpack(version: string, work: string): string {
  const tarballs = join(work, 'tarballs');
  mkdirSync(tarballs, { recursive: true });
  const [packed] = JSON.parse(
    run('npm', ['pack', `@sveltejs/kit@${version}`, '--json', '--pack-destination', tarballs], {
      cwd: work,
    })
  ) as { filename: string }[];
  const dir = join(work, version);
  mkdirSync(dir);
  run('tar', ['-xzf', join(tarballs, packed!.filename), '-C', dir, '--strip-components=1']);
  return dir;
}

/**
 * Git pathspecs for the files the published package has: its `files` field, as in
 * `["src", "!src/**\/*.spec.js", "types"]`. Tests and fixtures stay out. `package.json` is not
 * here: see `applyManifest`.
 */
function packageFiles(dir: string): string[] {
  const { files } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    files: string[];
  };
  const inPackage = (file: string) => `${KIT_PACKAGE_DIR}/${file}`;
  return files.flatMap((entry) => {
    if (!entry.startsWith('!')) return [inPackage(entry)];
    const pattern = inPackage(entry.slice(1));
    return [`:(exclude,glob)${pattern}`, `:(exclude,glob)${pattern}/**`];
  });
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

/**
 * Applies a PR's `package.json` change to the published one. pnpm rewrites `package.json` when it
 * publishes (indentation, key order, catalog versions), so a text diff from the repository does
 * not apply. This takes the keys the PR adds, changes or removes, and makes the same change in
 * the published file. A key the PR changes must have the same value in the published file as in
 * the repository before the PR; otherwise it stops. Returns whether the PR changes the file.
 */
function applyManifest(repo: string, base: string, head: string, dir: string, what: string) {
  const show = (commit: string) =>
    JSON.parse(git(repo, ['show', `${commit}:${KIT_PACKAGE_DIR}/package.json`])) as JsonObject;
  const before = show(base);
  const after = show(head);
  if (same(before, after)) return false;

  const file = join(dir, 'package.json');
  const text = readFileSync(file, 'utf8');
  const published = JSON.parse(text) as JsonObject;
  const conflicts: string[] = [];
  const merged = mergeJson(published, before, after, 'package.json', conflicts);
  if (conflicts.length > 0) {
    throw new Failure(
      [
        `${what} does not apply: the published package.json differs where the PR changes it:`,
        ...conflicts.map((path) => `  ${path}`),
      ].join('\n')
    );
  }
  const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? '  ';
  writeFileSync(file, JSON.stringify(merged, null, indent) + (text.endsWith('\n') ? '\n' : ''));
  return true;
}

/** `published` with the change from `before` to `after`. Keeps the key order of `published`. */
function mergeJson(
  published: JsonObject,
  before: JsonObject,
  after: JsonObject,
  path: string,
  conflicts: string[]
): JsonObject {
  const entries: [string, Json][] = [];
  for (const [key, value] of Object.entries(published)) {
    const at = `${path} > ${key}`;
    const inBefore = Object.hasOwn(before, key);
    const inAfter = Object.hasOwn(after, key);
    if (!inBefore && !inAfter) {
      entries.push([key, value]);
    } else if (inBefore && inAfter && same(before[key]!, after[key]!)) {
      entries.push([key, value]);
    } else if (isObject(value) && isObject(before[key]) && isObject(after[key])) {
      entries.push([key, mergeJson(value, before[key], after[key], at, conflicts)]);
    } else if (!inBefore || !same(value, before[key]!)) {
      conflicts.push(at);
    } else if (inAfter) {
      entries.push([key, after[key]!]);
    }
    // Else the PR removes the key.
  }
  // Keys the PR adds go after the key that comes before them in the PR.
  const afterKeys = Object.keys(after);
  afterKeys.forEach((key, index) => {
    if (Object.hasOwn(published, key)) return;
    if (Object.hasOwn(before, key)) {
      conflicts.push(`${path} > ${key}`);
      return;
    }
    const previous = afterKeys.slice(0, index).findLast((k) => entries.some(([e]) => e === k));
    const position = previous ? entries.findIndex(([e]) => e === previous) + 1 : 0;
    entries.splice(position, 0, [key, after[key]!]);
  });
  return Object.fromEntries(entries);
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function same(a: Json, b: Json): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Applies `diffFile` to `dir`. Every hunk must apply with its full context. If one does not, it
 * lists each hunk that failed and stops.
 */
function apply(diffFile: string, dir: string, what: string, work: string): void {
  // The folders are not in a repository; keep git from finding one above them.
  const options = { cwd: dir, env: { ...GIT_ENV, GIT_CEILING_DIRECTORIES: dirname(dir) } };
  const check = spawnSync('git', ['apply', '--check', diffFile], { ...options, encoding: 'utf8' });
  if (check.status === 0) {
    run('git', ['apply', diffFile], options);
    return;
  }
  // Apply what can be applied in a copy, to report every hunk that cannot.
  const copy = `${dir}-rejected`;
  cpSync(dir, copy, { recursive: true });
  const rejected = spawnSync('git', ['apply', '--reject', '--verbose', diffFile], {
    ...options,
    cwd: copy,
    encoding: 'utf8',
  });
  const report = rejected.stderr
    .split('\n')
    .filter((line) => /^(error: patch failed|Applying patch .* with|Rejected hunk)/.test(line))
    .join('\n');
  const rejects = findFiles(copy, '.rej').map((file) => `  ${join(copy, file)}`);
  throw new Failure(
    [
      `${what} does not apply:`,
      report || check.stderr.trim(),
      '',
      `The hunks that failed are in these files (the work folder ${work} stays):`,
      ...rejects,
    ].join('\n')
  );
}

/**
 * The diff from `a` to `b` (folders relative to `cwd`), with the git command and clean-up of
 * `pnpm patch-commit`, so the file is what `pnpm patch` writes.
 */
function diffFolders(cwd: string, a: string, b: string): string {
  const result = spawnSync(
    'git',
    [
      '-c',
      'core.safecrlf=false',
      '-c',
      'core.quotePath=false',
      'diff',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--ignore-cr-at-eol',
      '--irreversible-delete',
      '--full-index',
      '--no-index',
      '--text',
      '--no-ext-diff',
      '--no-color',
      '--',
      a,
      b,
    ],
    { cwd, env: GIT_ENV, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  );
  // `git diff --no-index` exits with 1 when the folders differ.
  if (result.status !== 1 || result.stderr) {
    throw new Failure(`git diff --no-index failed (exit ${result.status}):\n${result.stderr}`);
  }
  // Only in the header lines. A new file has the patched folder on both sides, and a deleted one
  // the original folder.
  const folder = new RegExp(`(^| )([ab])/(?:${escapeRegExp(a)}|${escapeRegExp(b)})/`, 'g');
  return result.stdout
    .replace(/^(?:diff --git|---|\+\+\+) .*$/gm, (line) => line.replace(folder, '$1$2/'))
    .replace(/\n\\ No newline at end of file\n$/, '\n');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFiles(dir: string, extension: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith(extension))
    .sort();
}

function git(repo: string, args: string[]): string {
  return run('git', ['-C', repo, ...args], { env: GIT_ENV });
}

function run(command: string, args: string[], options: SpawnSyncOptions = {}): string {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Failure(
      `${command} ${args.join(' ')} failed (exit ${result.status}):\n${String(result.stderr).trim()}`
    );
  }
  return String(result.stdout);
}

try {
  main();
} catch (error) {
  if (!(error instanceof Failure)) throw error;
  console.error(`kit-patch: ${error.message}`);
  process.exitCode = 1;
}
