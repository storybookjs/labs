import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { getChangelogEntry, splitChangeset, toSlug } from './changesets.ts';

/**
 * Release tooling behind `.github/workflows/release.yml`, which gives each package its own version
 * PR and publish job.
 *
 * Usage:
 *   node scripts/release.ts plan
 *     Outputs `packages`, the JSON names of the packages with pending changesets, and `publish`,
 *     the JSON `{ package, slug }` list of packages whose version isn't on npm yet.
 *   node scripts/release.ts publish-plan <package> --output <file>
 *     Writes the `changeset pack --from-publish-plan` plan for that package only.
 *   node scripts/release.ts version <package> --body-file <file>
 *     Applies the pending changesets of <package> only, and writes its version PR body. Outputs
 *     `branch` and `title`.
 *
 * Outputs go to `$GITHUB_OUTPUT` in GitHub Actions, and to stdout otherwise.
 */

/** One entry of `changeset publish-plan --output`. */
type PublishPlanEntry = {
  /** `publish`, or `tag` for packages that are only tagged. */
  kind: string;
  /** Package name. */
  name: string;
  /** Version to publish. */
  version: string;
};

/** `changeset publish-plan --output`. */
type PublishPlan = {
  /** Format version of the plan. */
  version: number;
  /** Groups of entries, published in order. */
  plan: PublishPlanEntry[][];
};

/** The part of `changeset status --output` used here. */
type ReleasePlan = {
  /** Every package's computed release, including `none` for unchanged ones. */
  releases: { name: string; type: string }[];
};

const ROOT_DIR = join(import.meta.dirname, '..');
const PACKAGES_DIR = join(ROOT_DIR, 'packages');
const CHANGESET_DIR = join(ROOT_DIR, '.changeset');
const NPM_REGISTRY = 'https://registry.npmjs.org';
const USAGE = `Usage:
  node scripts/release.ts plan
  node scripts/release.ts publish-plan <package> --output <file>
  node scripts/release.ts version <package> --body-file <file>`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    output: { type: 'string' },
    'body-file': { type: 'string' },
  },
});
const [command, packageName] = positionals;

try {
  // Pre mode's `pre.json` is shared by every package, and its archive in `.changeset/pre/` is keyed
  // by changeset ID, which split changesets reuse; neither fits per-package releases.
  if (existsSync(join(CHANGESET_DIR, 'pre.json'))) {
    throw new Error('Changesets pre mode is not supported; run `pnpm changeset pre exit`.');
  }
  if (command === 'plan') {
    await plan();
  } else if (command === 'publish-plan' && packageName && values.output) {
    writePublishPlan(packageName, values.output);
  } else if (command === 'version' && packageName && values['body-file']) {
    await version(packageName, values['body-file']);
  } else {
    fail(USAGE);
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}

/**
 * Finds the packages to open version PRs for, and the packages to publish.
 */
async function plan(): Promise<void> {
  const publicPackages = readPublicPackages();

  const status = readJsonFrom<ReleasePlan>(['changeset', 'status']);
  const versionPackages = [
    ...new Set(
      status.releases
        .filter((release) => release.type !== 'none' && publicPackages.has(release.name))
        .map((release) => release.name)
    ),
  ];

  const publishPackages: { package: string; slug: string }[] = [];
  for (const entry of readPublishEntries()) {
    // Its pending changes are on main but not in its version, so packing main would ship them
    // under that version (e.g. a failed publish retried after more changes landed).
    if (versionPackages.includes(entry.name)) {
      warn(
        `${entry.name}@${entry.version} isn't on npm, but ${entry.name} has pending changesets; skipping it until its version PR is merged.`
      );
      continue;
    }
    // npm only allows trusted publishing on packages that already exist, so a package awaiting its
    // manual first publish (see CONTRIBUTING.md) would fail every release run.
    if (await isOnNpm(entry.name)) {
      publishPackages.push({ package: entry.name, slug: toSlug(entry.name) });
    } else {
      warn(`${entry.name} isn't on npm yet, so it needs a manual first publish; skipping it.`);
    }
  }

  setOutputs({
    packages: JSON.stringify(versionPackages),
    publish: JSON.stringify(publishPackages),
  });
}

/**
 * Writes a publish plan for one package, so its pack and publish jobs never touch other packages.
 */
function writePublishPlan(name: string, file: string): void {
  const publishPlan = readJsonFrom<PublishPlan>(['changeset', 'publish-plan']);
  const plan = publishPlan.plan
    .map((group) => group.filter((entry) => entry.name === name))
    .filter((group) => group.length > 0);
  if (plan.length === 0) throw new Error(`${name} has no version to publish.`);
  writeFileSync(file, JSON.stringify({ ...publishPlan, plan }, null, 2));
}

/**
 * Runs `changeset version` for one package, leaving the other packages' changesets pending.
 */
async function version(name: string, bodyFile: string): Promise<void> {
  const publicPackages = readPublicPackages();
  if (!publicPackages.has(name)) throw new Error(`${name} isn't a published package in packages/.`);
  const ignored = [...publicPackages].filter((other) => other !== name);

  // `changeset version --ignore` rejects changesets that mix ignored and versioned packages, so
  // they're narrowed to this package and then given back the other packages' releases. Rewriting in
  // place keeps the file's git history, which the changelog uses for the PR link and author.
  const narrowed: { path: string; original: string; rest: string }[] = [];
  let versioned = false;
  try {
    for (const file of readdirSync(CHANGESET_DIR)) {
      if (!file.endsWith('.md') || file === 'README.md') continue;
      const path = join(CHANGESET_DIR, file);
      const original = readFileSync(path, 'utf8');
      // Other packages' changesets are left to `changeset version`, so they can't fail this job.
      if (!original.includes(name)) continue;
      const split = splitChangeset(original, name);
      if (!split?.rest) continue;
      writeFileSync(path, split.own);
      narrowed.push({ path, original, rest: split.rest });
    }
    run('pnpm', ['changeset', 'version', ...ignored.flatMap((other) => ['--ignore', other])]);
    versioned = true;
  } finally {
    // On failure, the changesets are put back as they were.
    for (const { path, original, rest } of narrowed) {
      writeFileSync(path, versioned ? rest : original);
    }
  }

  const dir = findPackageDir(name);
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    version: string;
  };
  const changelog = readFileSync(join(dir, 'CHANGELOG.md'), 'utf8');
  const firstPublishNote = (await isOnNpm(name))
    ? ''
    : `> [!WARNING]
> \`${name}\` isn't on npm yet, and npm only allows trusted publishing on existing packages. Do the manual first publish from \`main\` (see CONTRIBUTING.md) before merging, or merging won't publish anything.

`;
  writeFileSync(
    bodyFile,
    `${firstPublishNote}This PR was opened by the release workflow. Merging it publishes \`${name}@${manifest.version}\` to npm and creates its GitHub release. It's refreshed whenever changesets for \`${name}\` land on \`main\`.

# Releases
## ${name}@${manifest.version}

${getChangelogEntry(changelog, manifest.version)}
`
  );

  setOutputs({
    branch: `changeset-release/${toSlug(name)}`,
    title: `chore: release ${name}@${manifest.version}`,
  });
}

/** Publish entries of `changeset publish-plan`: versions that aren't on npm yet. */
function readPublishEntries(): PublishPlanEntry[] {
  const publishPlan = readJsonFrom<PublishPlan>(['changeset', 'publish-plan']);
  return publishPlan.plan.flat().filter((entry) => entry.kind === 'publish');
}

/** Names of the packages under packages/ that are published to npm. */
function readPublicPackages(): Set<string> {
  const names = new Set<string>();
  for (const dir of readdirSync(PACKAGES_DIR)) {
    const manifest = readManifest(join(PACKAGES_DIR, dir));
    if (manifest?.name && !manifest.private) names.add(manifest.name);
  }
  return names;
}

function findPackageDir(name: string): string {
  for (const dir of readdirSync(PACKAGES_DIR)) {
    if (readManifest(join(PACKAGES_DIR, dir))?.name === name) return join(PACKAGES_DIR, dir);
  }
  throw new Error(`No package named ${name} in packages/.`);
}

/** Reads a package.json; returns undefined when the folder has none (e.g. a leftover folder). */
function readManifest(dir: string): { name?: string; private?: boolean } | undefined {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Unlike `changeset publish-plan`, network errors throw instead of counting as unpublished. */
async function isOnNpm(name: string): Promise<boolean> {
  const response = await fetch(`${NPM_REGISTRY}/${name.replaceAll('/', '%2f')}`, {
    method: 'HEAD',
  });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`npm registry returned ${response.status} for ${name}.`);
  return true;
}

/** Runs a changesets command that takes `--output <file>`, and parses that file. */
function readJsonFrom<T>(args: string[]): T {
  const outDir = mkdtempSync(join(tmpdir(), 'changeset-'));
  try {
    const outFile = join(outDir, 'out.json');
    run('pnpm', [...args, '--output', outFile]);
    return JSON.parse(readFileSync(outFile, 'utf8')) as T;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

/** Runs a command with inherited stdio; throws when it fails. */
function run(cmd: string, args: string[]): void {
  const result = spawnSync(cmd, args, { cwd: ROOT_DIR, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed.`);
}

function setOutputs(outputs: Record<string, string>): void {
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
  else process.stdout.write(lines.join(''));
}

function warn(message: string): void {
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${message}` : message);
}

/** Reports the error as a GitHub Actions annotation and exits. */
function fail(message: string): never {
  console.error(process.env.GITHUB_ACTIONS ? `::error::${message}` : message);
  process.exit(1);
}
