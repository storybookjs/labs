/**
 * The args a canvas renders a story with. Storybook's args come from the read mount, so a callback
 * or a state in them belongs to the off-screen copy. The `<Story>` on the canvas has its own.
 */
import { serialize } from 'ohash';
import { includeConditionalArg } from 'storybook/internal/csf';
import { isProxy, isRef } from 'vue';

type Args = Record<string, unknown>;

/**
 * Whether Controls can hold a value: a primitive, or arrays and plain objects of them. A function,
 * a ref, a reactive object or a class instance belongs to the component that made it.
 */
export function isPlainData(value: unknown, ancestors: Set<object> = new Set()): boolean {
  if (value === null || typeof value !== 'object') return typeof value !== 'function';
  if (isRef(value) || isProxy(value) || ancestors.has(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return false;
  ancestors.add(value);
  const plain = Object.values(value).every((item) => isPlainData(item, ancestors));
  ancestors.delete(value);
  return plain;
}

/** The story does not set the arg now. */
const NOT_SET: unique symbol = Symbol('not set');

/** What a canvas remembers of a plain arg: its last values, and which side changed last. */
interface ArgState {
  live: string | typeof NOT_SET;
  store: string;
  winner: 'live' | 'store';
  sent?: string;
}

export type LiveArgsState = Map<string, ArgState>;

export interface MergeLiveArgsOptions {
  /** The args Storybook renders the story with: the ones of the read mount, and Controls edits. */
  storeArgs: Args;
  /** The args of the story before any Controls edit. */
  initialArgs?: Args;
  /** The args the `<Story>` components of the canvas set now, for this story and its `extend`. */
  liveArgs: Args;
  /** The keys those `<Story>` components set in the read mount. */
  readKeys: ReadonlySet<string>;
  metaArgs?: Args;
  argTypes?: Record<string, { mapping?: unknown; if?: unknown } | undefined>;
  globals?: Record<string, unknown>;
  /** The args "Reset controls" was just asked for: their next change gives them back to the story. */
  resetKeys?: Set<string>;
  /** Kept by the canvas between two calls. */
  state: LiveArgsState;
}

/**
 * Merges the args of the canvas into the ones of Storybook. An instance value always comes from
 * the canvas. For plain data the side that changed last wins, and `send` has what Storybook should
 * be told, so that Controls follow.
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
  } = options;
  const { resetKeys, globals = {} } = options;
  const args: Args = { ...storeArgs };
  const send: Args = {};
  const isInitial = (key: string) =>
    !initialArgs || serialize(storeArgs[key]) === serialize(initialArgs[key]);

  /** Which side has the arg, from what changed since the last call. */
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
      if (isSet || key in metaArgs) args[key] = value;
      else delete args[key];
      continue;
    }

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
