/**
 * Computes the args a canvas renders a story with. Storybook's args come from the off-screen read mount, so they are merged with the "live" args of the `<Story>` components on the canvas.
 */
import { serialize } from 'ohash';
import { includeConditionalArg } from 'storybook/internal/csf';
import { fn, isMockFunction, type Mock } from 'storybook/test';
import { isProxy, isRef } from 'vue';

type Args = Record<string, unknown>;

/**
 * Whether Controls can hold `value`: a primitive, a date, or non-circular arrays and plain objects of them. Refs and reactive objects are not plain data.
 */
export function isPlainData(value: unknown, ancestors: Set<object> = new Set()): boolean {
  if (value === null || typeof value !== 'object') return typeof value !== 'function';
  if (value instanceof Date) return true;
  if (isRef(value) || isProxy(value) || ancestors.has(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return false;
  ancestors.add(value);
  const plain = Object.values(value).every((item) => isPlainData(item, ancestors));
  ancestors.delete(value);
  return plain;
}

/** Marks an arg that the story does not currently set. */
const NOT_SET: unique symbol = Symbol('not set');

/** What a canvas remembers about a plain-data arg between two merges. */
interface ArgState {
  /** Serialized value set by the `<Story>`, or `NOT_SET`. */
  live: string | typeof NOT_SET;
  /** Serialized value in Storybook's args. */
  store: string;
  /** Side whose value is rendered: the last one to change. */
  winner: 'live' | 'store';
  /** Serialized value last sent to Storybook. */
  sent?: string;
}

/** State of each arg, by name, kept by a canvas between calls to {@link mergeLiveArgs}. */
export type LiveArgsState = Map<string, ArgState>;

/** The spy a canvas renders for each arg, and the spy of the last render it calls. */
export type LiveSpies = Map<string, { spy: Mock; latest: Mock }>;

export interface MergeLiveArgsOptions {
  /** Storybook's args: those of the read mount, plus Controls edits. */
  storeArgs: Args;
  /** Args of the story before any Controls edit. */
  initialArgs?: Args;
  /** Args set on the canvas by the `<Story>` of this story and of the stories it extends. */
  liveArgs: Args;
  /** Names of the args those `<Story>` components set during the read mount. */
  readKeys: ReadonlySet<string>;
  /** Args of the meta, used when no story sets the arg. */
  metaArgs?: Args;
  /** Arg types of the story. Args with a `mapping` are skipped; a false `if` removes the arg. */
  argTypes?: Record<string, { mapping?: unknown; if?: unknown } | undefined>;
  /** Storybook globals, to evaluate the `if` conditions of the arg types. */
  globals?: Record<string, unknown>;
  /** Args just reset in Controls: the story's value wins on their next change. */
  resetKeys?: Set<string>;
  /** State kept by the canvas between two calls. */
  state: LiveArgsState;
  /** Spies kept by the canvas between two calls. */
  spies: LiveSpies;
}

/** A spy of the canvas for an arg, named after it, that calls the spy of the last render. */
function liveSpy(key: string, latest: Mock, spies: LiveSpies): Mock {
  const kept = spies.get(key);
  if (kept) {
    kept.latest = latest;
    return kept.spy;
  }
  const entry = {
    latest,
    spy: fn(function (this: unknown, ...args: unknown[]) {
      return entry.latest.apply(this, args);
    }).mockName(key),
  };
  spies.set(key, entry);
  return entry.spy;
}

/**
 * Merges the live args of the canvas into Storybook's args:
 * - values Controls cannot hold come from the canvas;
 * - for plain data, the side that changed last wins.
 *
 * @returns `args` to render the story with, and `send`, the args to send to Controls.
 */
export function mergeLiveArgs(options: MergeLiveArgsOptions): { args: Args; send: Args } {
  const {
    storeArgs,
    initialArgs,
    liveArgs,
    readKeys,
    metaArgs = {},
    argTypes = {},
    state,
    spies,
  } = options;
  const { resetKeys, globals = {} } = options;
  const args: Args = { ...storeArgs };
  const send: Args = {};
  const isInitial = (key: string) =>
    !initialArgs || serialize(storeArgs[key]) === serialize(initialArgs[key]);

  /** Returns which side's value to render for `key`, based on what changed since the last call. */
  const winnerOf = (key: string, live: ArgState['live'], store: string): ArgState['winner'] => {
    const last = state.get(key);
    if (!last) return isInitial(key) ? 'live' : 'store';
    if (live !== last.live) return 'live';
    // Storybook answering what it was sent is not an edit made in Controls.
    if (store === last.store || store === last.sent) return last.winner;
    return resetKeys?.delete(key) ? 'live' : 'store';
  };

  const keys = [...new Set([...Object.keys(liveArgs), ...readKeys, ...state.keys()])];
  // The args with a condition come last: it is checked against the args that are rendered.
  const conditional = (key: string) => argTypes[key]?.if !== undefined;
  for (const key of [...keys.filter((k) => !conditional(k)), ...keys.filter(conditional)]) {
    // Core maps these values: they stay its own.
    if (argTypes[key]?.mapping !== undefined) continue;
    // Core hides an arg whose `if` condition is false: it stays hidden.
    if (conditional(key) && !includeConditionalArg(argTypes[key] as never, args, globals)) {
      delete args[key];
      continue;
    }

    const isSet = key in liveArgs;
    // What the story inherits shows when it does not set the arg.
    const value = isSet ? liveArgs[key] : metaArgs[key];
    if (!isPlainData(value)) {
      state.delete(key);
      // A spy written in the template is a new one at each render: one spy calls the latest, so
      // its calls add up, and it is named as core names the spies of its args, so Actions log it.
      if (isSet && isMockFunction(value)) {
        args[key] = liveSpy(key, value, spies);
        continue;
      }
      spies.delete(key);
      if (isSet || key in metaArgs) args[key] = value;
      else delete args[key];
      continue;
    }

    spies.delete(key);
    const live = isSet ? serialize(value) : NOT_SET;
    const store = serialize(storeArgs[key]);
    const last = state.get(key);
    const winner = winnerOf(key, live, store);
    // What was sent only counts until Storybook has another value.
    let sent = last && (store === last.store || store === last.sent) ? last.sent : undefined;
    if (winner === 'live') {
      if (isSet || key in metaArgs) args[key] = value;
      else delete args[key];
      const wanted = serialize(value);
      if (wanted !== store && wanted !== sent) {
        send[key] = value;
        sent = wanted;
      }
    }
    state.set(key, { live, store, winner, sent });
  }
  return { args, send };
}
