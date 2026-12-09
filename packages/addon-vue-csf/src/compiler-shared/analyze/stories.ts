import { sanitize, storyNameFromExport } from 'storybook/internal/csf';
import { capitalize } from 'vue';

import { storyNameToExportName } from '../../shared/export-name.ts';
import { VueCsfError } from '../errors.ts';
import { RESERVED_PREFIX } from './script.ts';

/** What tools read statically from one `<Story>` of a `.stories.vue` file. */
export interface VueCsfStory {
  name?: string;
  exportName: string;
  extend?: string;
  tags: string[];
  /** `undefined` when the `<Story>` has no `as-child`, so it inherits the one it extends. */
  asChild?: boolean;
  /** Slots written on the `<Story>`: `default`, `template` or any forwarded slot name. */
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

/** The part of a story's id that Storybook derives from its export name. */
function storyIdPart(exportName: string): string {
  return sanitize(storyNameFromExport(exportName));
}

/** Why an export name cannot be used, or `undefined` when it can. */
export function exportNameProblem(value: string): string | undefined {
  if (!/^[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*$/u.test(value)) {
    return 'is not a valid JavaScript identifier';
  }
  if (RESERVED_WORDS.has(value)) return 'is a reserved word in JavaScript';
  if (
    value === '__namedExportsOrder' ||
    value.startsWith(RESERVED_PREFIX) ||
    value.startsWith('$__')
  ) {
    return 'is reserved for the code the addon generates';
  }
  if (value === '__esModule') return 'is not read as a story by Storybook';
  if (storyIdPart(value) === '') return 'has no letter or digit to make a story id from';
  return undefined;
}

export function suggestExportName(value: string): string {
  const cleaned = value.replace(/[^\p{ID_Continue}$]/gu, '');
  const candidate = /^[\p{ID_Start}$_]/u.test(cleaned) ? cleaned : `Story${cleaned}`;
  return exportNameProblem(candidate) ? `My${capitalize(candidate)}` : candidate;
}

/**
 * Checks the stories of a file together: valid and unique export names that are free in the
 * module, unique names, and valid `extend` chains.
 */
export function checkStories(
  stories: VueCsfStory[],
  scriptBindings: ReadonlySet<string>,
  filename: string
): void {
  const byExportName = new Map<string, VueCsfStory>();
  for (const story of stories) {
    const { name, exportName } = story;
    const problem = exportNameProblem(exportName);
    if (problem) {
      throw new VueCsfError(
        filename,
        name !== undefined && storyNameToExportName(name) === exportName
          ? `the story name "${name}" gives the export name "${exportName}", which ${problem}. Add an \`export-name\` to the <Story>, e.g. export-name="${suggestExportName(exportName)}".`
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
        `a story cannot have the export name "${story.exportName}": the script already imports or declares \`${story.exportName}\`, and the story is exported from the same module. Give the story an \`export-name\`, e.g. export-name="${story.exportName}Story".`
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

/** The story an `extend` value points at: by name, else by export name. */
export function resolveExtend(value: string, stories: VueCsfStory[]): VueCsfStory | undefined {
  return (
    stories.find((story) => story.name === value) ??
    stories.find((story) => story.exportName === value)
  );
}

/** The stories a story extends, nearest first. */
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

/**
 * A story's tags as core composes them: `.extend()` puts the tags of the story it extends first.
 */
export function storyTags(story: VueCsfStory, stories: VueCsfStory[]): string[] {
  return [
    ...parentsOf(story, stories)
      .reverse()
      .flatMap((parent) => parent.tags),
    ...story.tags,
  ];
}

/** Export names ordered so that each story comes after the story it extends. */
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
