import { sanitize, storyNameFromExport } from 'storybook/internal/csf';
import { capitalize } from 'vue';

import { storyNameToExportName } from '../../shared/export-name.ts';
import { VueCsfError } from '../errors.ts';
import { RESERVED_PREFIX } from './script.ts';

/** Static data of a `<Story>`. */
export interface VueCsfStory {
  name?: string;
  /** `export-name` attribute, or else derived from `name`. */
  exportName: string;
  /** Name or export name of the extended story. */
  extend?: string;
  /** Own tags, without the extended stories' ones. */
  tags: string[];
  /** `undefined` when absent, so it is inherited from `extend`. */
  asChild?: boolean;
  /** Slots written in the `<Story>`. */
  slots: string[];
}

const RESERVED_WORDS = new Set(
  (
    'break case catch class const continue debugger default delete do else enum export extends ' +
    'false finally for function if import in instanceof new null return super switch this throw ' +
    'true try typeof var void while with yield let static implements interface package private ' +
    'protected public await arguments eval'
  ).split(' ')
);

/**
 * Story id part derived from an export name.
 *
 * @example
 * ```ts
 * storyIdPart('PrimaryButton'); // 'primary-button'
 * ```
 */
function storyIdPart(exportName: string): string {
  return sanitize(storyNameFromExport(exportName));
}

/** Why an export name is invalid, e.g. `is a reserved word in JavaScript`. */
export function exportNameProblem(value: string): string | undefined {
  if (!/^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u.test(value)) {
    return 'is not a valid JavaScript identifier';
  }
  if (RESERVED_WORDS.has(value)) return 'is a reserved word in JavaScript';
  if (value === '__namedExportsOrder' || value.startsWith(RESERVED_PREFIX)) {
    return 'is reserved for the code the addon generates';
  }
  if (value === '__esModule') return 'is not read as a story by Storybook';
  if (value === '__proto__') return 'cannot be used as a story export name';
  if (storyIdPart(value) === '') return 'has no letter or digit to make a story id from';
  return undefined;
}

/** A valid export name close to `value`, that the script does not take. */
export function suggestExportName(value: string, taken: ReadonlySet<string>): string {
  const cleaned = value.replace(/[^\p{ID_Continue}$]/gu, '');
  const base = /^[\p{ID_Start}$_]/u.test(cleaned) ? cleaned : `Story${cleaned}`;
  const isFree = (candidate: string) => !exportNameProblem(candidate) && !taken.has(candidate);
  if (isFree(base)) return base;
  for (let suffix = 1; ; suffix++) {
    const candidate = `My${capitalize(base)}${suffix === 1 ? '' : suffix}`;
    if (isFree(candidate)) return candidate;
  }
}

/**
 * Check the stories of a file against each other.
 *
 * @throws {VueCsfError} When:
 * - an export name is invalid, duplicated or taken by the script;
 * - a name is duplicated or is another story's export name;
 * - two export names give the same story id;
 * - an `extend` is unknown or loops.
 */
export function checkStories(
  stories: VueCsfStory[],
  scriptBindings: ReadonlySet<string>,
  filename: string
): void {
  const byExportName = new Map<string, VueCsfStory>();
  const taken = new Set([...scriptBindings, ...stories.map((story) => story.exportName)]);
  for (const story of stories) {
    const { name, exportName } = story;
    const problem = exportNameProblem(exportName);
    if (problem) {
      throw new VueCsfError(
        filename,
        name !== undefined && storyNameToExportName(name) === exportName
          ? `the story name "${name}" gives the export name "${exportName}", which ${problem}. Add an \`export-name\` to the <Story>, e.g. export-name="${suggestExportName(exportName, taken)}".`
          : `the \`export-name\` "${exportName}" ${problem}`
      );
    }
    if (byExportName.has(story.exportName)) {
      throw new VueCsfError(
        filename,
        `two stories have the export name "${story.exportName}"; give one an \`export-name\``
      );
    }
    if (scriptBindings.has(story.exportName)) {
      throw new VueCsfError(
        filename,
        `a story cannot have the export name "${story.exportName}": the script already imports or declares \`${story.exportName}\`. Give the story an \`export-name\`, e.g. export-name="${suggestExportName(`${story.exportName}Story`, taken)}".`
      );
    }
    byExportName.set(story.exportName, story);
  }
  const names = new Set<string>();
  for (const { name, exportName } of stories) {
    if (name === undefined) continue;
    if (names.has(name)) {
      throw new VueCsfError(filename, `two stories have the name "${name}"; rename one`);
    }
    names.add(name);
    // `extend` takes a name or an export name, so one value must point at one story.
    const other = byExportName.get(name);
    if (other && other.exportName !== exportName) {
      throw new VueCsfError(
        filename,
        `"${name}" is the name of a story and the export name of another one, so \`extend="${name}"\` could mean either; rename one`
      );
    }
  }
  const byIdPart = new Map<string, VueCsfStory>();
  for (const story of stories) {
    const idPart = storyIdPart(story.exportName);
    const other = byIdPart.get(idPart);
    if (other) {
      throw new VueCsfError(
        filename,
        `the export names "${other.exportName}" and "${story.exportName}" give the same story id ("${idPart}"); change one \`export-name\``
      );
    }
    byIdPart.set(idPart, story);
  }
  for (const story of stories) {
    if (story.extend === undefined) continue;
    const seen = new Set([story.exportName]);
    let parent = resolveExtend(story.extend, stories);
    if (!parent) {
      throw new VueCsfError(
        filename,
        `story "${story.exportName}" extends "${story.extend}", which is not a story in this file`
      );
    }
    while (parent) {
      if (seen.has(parent.exportName)) {
        throw new VueCsfError(
          filename,
          `story "${story.exportName}" extends itself through \`extend\``
        );
      }
      seen.add(parent.exportName);
      parent = parent.extend === undefined ? undefined : resolveExtend(parent.extend, stories);
    }
  }
}

/** Story an `extend` value points at, by name first, then by export name. */
export function resolveExtend(value: string, stories: VueCsfStory[]): VueCsfStory | undefined {
  return (
    stories.find((story) => story.name === value) ??
    stories.find((story) => story.exportName === value)
  );
}

/** Stories a story extends, nearest first. */
export function parentsOf(story: VueCsfStory, stories: VueCsfStory[]): VueCsfStory[] {
  const parents: VueCsfStory[] = [];
  for (
    let parent = story.extend === undefined ? undefined : resolveExtend(story.extend, stories);
    parent && parent !== story && !parents.includes(parent);
    parent = parent.extend === undefined ? undefined : resolveExtend(parent.extend, stories)
  ) {
    parents.push(parent);
  }
  return parents;
}

/** Tags of a story and its parents, farthest parent first, as `.extend()` composes them. */
export function storyTags(story: VueCsfStory, stories: VueCsfStory[]): string[] {
  return [
    ...parentsOf(story, stories)
      .reverse()
      .flatMap((parent) => parent.tags),
    ...story.tags,
  ];
}

/** Order the stories so that each one comes after the story it extends. */
export function orderByParents(stories: VueCsfStory[]): VueCsfStory[] {
  const ordered: VueCsfStory[] = [];
  const done = new Set<string>();
  const add = (story: VueCsfStory) => {
    if (done.has(story.exportName)) return;
    // Marked before its parent, so an `extend` loop ends.
    done.add(story.exportName);
    const parent = story.extend === undefined ? undefined : resolveExtend(story.extend, stories);
    if (parent) add(parent);
    ordered.push(story);
  };
  stories.forEach(add);
  return ordered;
}
