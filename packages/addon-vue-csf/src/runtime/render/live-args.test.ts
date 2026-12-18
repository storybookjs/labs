import { fn } from 'storybook/test';
import { describe, expect, it } from 'vite-plus/test';
import { reactive, ref } from 'vue';

import { isPlainData, type LiveArgsState, type LiveSpies, mergeLiveArgs } from './live-args.ts';

describe('isPlainData', () => {
  it('is true for what Controls can hold', () => {
    for (const value of [
      'a',
      1,
      true,
      null,
      undefined,
      new Date(0),
      [1, { a: ['b'] }],
      { a: { b: null, at: new Date(0) } },
    ]) {
      expect(isPlainData(value)).toBe(true);
    }
  });

  it('is true for an object used twice, which is not a cycle', () => {
    const shared = { count: 1 };
    expect(isPlainData({ a: shared, b: [shared] })).toBe(true);
  });

  it('is false for what belongs to a component instance', () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    for (const value of [
      () => {},
      ref(1),
      reactive({ a: 1 }),
      new Map(),
      { on: () => {} },
      cycle,
    ]) {
      expect(isPlainData(value)).toBe(false);
    }
  });
});

describe('mergeLiveArgs', () => {
  /** A canvas of a story whose `<Story>` set `label` and `onClick` in the read mount. */
  function canvas(initialArgs: Record<string, unknown>, options: object = {}) {
    const state: LiveArgsState = new Map();
    const spies: LiveSpies = new Map();
    const readKeys = new Set(Object.keys(initialArgs));
    return (liveArgs: Record<string, unknown>, storeArgs = initialArgs) =>
      mergeLiveArgs({ storeArgs, initialArgs, liveArgs, readKeys, state, spies, ...options });
  }
  const readClick = () => {};
  const liveClick = () => {};

  it('takes functions from the canvas and never sends them', () => {
    const render = canvas({ label: 'a', onClick: readClick });
    expect(render({ label: 'a', onClick: liveClick })).toEqual({
      args: { label: 'a', onClick: liveClick },
      send: {},
    });
  });

  it('renders a spy of the canvas named after its arg, so that Actions log it', () => {
    const render = canvas({ onClick: fn() });
    const onClick = fn(() => 1);
    const rendered = render({ onClick }).args.onClick as typeof onClick;
    expect(rendered.getMockName()).toBe('onClick');
    expect(rendered()).toBe(1);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('keeps one spy while the stories component writes a new one at each render', () => {
    const render = canvas({ onClick: fn() });
    const first = fn(() => 1);
    const rendered = render({ onClick: first }).args.onClick as typeof first;
    rendered();
    const next = fn(() => 2);
    expect(render({ onClick: next }).args.onClick).toBe(rendered);
    expect(rendered()).toBe(2);
    expect(rendered).toHaveBeenCalledTimes(2);
    expect(first).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
  });

  it('keeps what the play function set on the spy', () => {
    const render = canvas({ onSubmit: fn() });
    const rendered = render({ onSubmit: fn() }).args.onSubmit as ReturnType<typeof fn>;
    rendered.mockReturnValue(3);
    render({ onSubmit: fn() });
    expect(rendered()).toBe(3);
  });

  it('renders a function that is not a spy as it is', () => {
    const render = canvas({ onClick: fn() });
    render({ onClick: fn() });
    expect(render({ onClick: liveClick }).args.onClick).toBe(liveClick);
  });

  it('lets Controls edit a date', () => {
    const render = canvas({ at: new Date(0) });
    render({ at: new Date(0) });
    // The date control sends a timestamp.
    expect(render({ at: new Date(0) }, { at: 1000 }).args).toEqual({ at: 1000 });
  });

  it('follows the data of the canvas and sends it once', () => {
    const render = canvas({ label: 'Clicked 0' });
    expect(render({ label: 'Clicked 0' }).send).toEqual({});
    expect(render({ label: 'Clicked 1' })).toEqual({
      args: { label: 'Clicked 1' },
      send: { label: 'Clicked 1' },
    });
    // Rendered again before Storybook answered, then with its answer.
    expect(render({ label: 'Clicked 1' }).send).toEqual({});
    expect(render({ label: 'Clicked 1' }, { label: 'Clicked 1' })).toEqual({
      args: { label: 'Clicked 1' },
      send: {},
    });
  });

  it('sees a change inside an object that stays the same object', () => {
    const render = canvas({ user: { name: 'a' } });
    const user = { name: 'a' };
    render({ user });
    user.name = 'b';
    expect(render({ user }).send).toEqual({ user: { name: 'b' } });
  });

  it('lets the side that changed last win', () => {
    const render = canvas({ label: 'Clicked 0' });
    render({ label: 'Clicked 3' }, { label: 'Clicked 0' });
    // Edited in Controls.
    expect(render({ label: 'Clicked 3' }, { label: 'Hello' })).toEqual({
      args: { label: 'Hello' },
      send: {},
    });
    // Then changed by the script.
    expect(render({ label: 'Clicked 4' }, { label: 'Hello' })).toEqual({
      args: { label: 'Clicked 4' },
      send: { label: 'Clicked 4' },
    });
  });

  it('keeps an edit made in Controls before the canvas mounted', () => {
    const render = canvas({ label: 'Clicked 0' });
    expect(render({ label: 'Clicked 0' }, { label: 'Hello' })).toEqual({
      args: { label: 'Hello' },
      send: {},
    });
  });

  it('gives the arg back to the story on "Reset controls", and tells Storybook', () => {
    const resetKeys = new Set<string>();
    const render = canvas({ label: 'Clicked 0' }, { resetKeys });
    render({ label: 'Clicked 4' }, { label: 'Clicked 0' });
    render({ label: 'Clicked 4' }, { label: 'Hello' });
    resetKeys.add('label');
    expect(render({ label: 'Clicked 4' }, { label: 'Clicked 0' })).toEqual({
      args: { label: 'Clicked 4' },
      send: { label: 'Clicked 4' },
    });
    expect(resetKeys.size).toBe(0);
  });

  it('keeps an edit that puts the first value back, which is not a reset', () => {
    const render = canvas({ label: 'first' });
    render({ label: 'first' });
    render({ label: 'second' });
    render({ label: 'second' }, { label: 'second' });
    expect(render({ label: 'second' }, { label: 'first' })).toEqual({
      args: { label: 'first' },
      send: {},
    });
  });

  it('leaves a mapped arg to core', () => {
    const render = canvas({ size: 'large' }, { argTypes: { size: { mapping: { large: 2 } } } });
    expect(render({ size: 'small' }, { size: 2 })).toEqual({ args: { size: 2 }, send: {} });
  });

  it('keeps an arg hidden while its `if` condition is false', () => {
    const argTypes = { hidden: { if: { arg: 'enabled', truthy: true } } };
    const render = canvas({ enabled: false }, { argTypes });
    expect(render({ enabled: false, hidden: 42 }, { enabled: false })).toEqual({
      args: { enabled: false },
      send: {},
    });
    expect(render({ enabled: true, hidden: 42 }, { enabled: false })).toEqual({
      args: { enabled: true, hidden: 42 },
      send: { enabled: true, hidden: 42 },
    });
  });

  it('checks the condition against the value Controls gave, not the one of the script', () => {
    const argTypes = { detail: { if: { arg: 'enabled', truthy: true } } };
    const render = canvas({ enabled: true, detail: 'first' }, { argTypes });
    render({ enabled: true, detail: 'first' });
    // `enabled` switched off in Controls: core hides `detail`.
    render({ enabled: true, detail: 'first' }, { enabled: false });
    expect(render({ enabled: true, detail: 'second' }, { enabled: false })).toEqual({
      args: { enabled: false },
      send: {},
    });
  });

  it('follows an arg that becomes undefined, then gets a value again', () => {
    const render = canvas({ label: 'initial' });
    render({ label: 'initial' });
    expect(render({ label: undefined })).toEqual({
      args: { label: undefined },
      send: { label: undefined },
    });
    // Storybook drops an arg it is sent as undefined.
    expect(render({ label: 'restored' }, {})).toEqual({
      args: { label: 'restored' },
      send: { label: 'restored' },
    });
  });

  it('shows what the story inherits when it stops setting an arg, and tells Storybook', () => {
    const render = canvas({ label: 'initial' }, { metaArgs: { label: 'meta' } });
    render({ label: 'initial' });
    render({ label: 'updated' });
    // Storybook has the value it was sent: this is not an edit made in Controls.
    expect(render({}, { label: 'updated' })).toEqual({
      args: { label: 'meta' },
      send: { label: 'meta' },
    });
    expect(render({}, { label: 'meta' })).toEqual({ args: { label: 'meta' }, send: {} });
  });

  it('takes an arg back when the story sets it again', () => {
    const render = canvas({ label: 'first' }, { metaArgs: { label: 'meta' } });
    render({ label: 'first' });
    render({ label: 'second' });
    render({}, { label: 'second' });
    expect(render({ label: 'third' }, { label: 'meta' })).toEqual({
      args: { label: 'third' },
      send: { label: 'third' },
    });
  });

  it('uses an inherited callback without sending it', () => {
    const inherited = () => 'meta';
    const render = canvas({ onPress: () => 'read' }, { metaArgs: { onPress: inherited } });
    render({ onPress: () => 'local' });
    expect(render({})).toEqual({ args: { onPress: inherited }, send: {} });
  });

  it('lets the story win when it stops setting an arg after an edit in Controls', () => {
    const render = canvas({ label: 'initial' }, { metaArgs: { label: 'meta' } });
    render({ label: 'initial' });
    render({ label: 'initial' }, { label: 'Hello' });
    expect(render({}, { label: 'Hello' })).toEqual({
      args: { label: 'meta' },
      send: { label: 'meta' },
    });
    // Then Controls again.
    expect(render({}, { label: 'Again' })).toEqual({ args: { label: 'Again' }, send: {} });
  });

  it('removes an arg the story added, then stopped setting', () => {
    const render = canvas({});
    render({ label: 'added' });
    expect(render({}, { label: 'added' })).toEqual({ args: {}, send: { label: undefined } });
  });

  it('adds an arg the story starts setting', () => {
    const render = canvas({});
    expect(render({ label: 'new' })).toEqual({ args: { label: 'new' }, send: { label: 'new' } });
  });
});
