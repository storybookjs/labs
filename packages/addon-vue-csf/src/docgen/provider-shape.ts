/** What a batched provider returns for one input (Storybook 11.1 and later). */
type Settled<Payload> = PromiseSettledResult<Payload | undefined>;

/** A provider of Storybook 11.0: one input, one payload. */
type SingleProvider<Input, Payload> = (input: Input) => Promise<Payload | undefined>;

/** A provider of Storybook 11.1 and later: a list of inputs, one settled result for each, in the same order. */
type BatchProvider<Input, Payload> = (inputs: readonly Input[]) => Promise<Settled<Payload>[]>;

/** How one input is handled: answered here, or passed to the next provider and its payload finished. */
export type Prepared<Input, Payload> =
  | { payload: Payload | undefined }
  | { input: Input; finish?: (payload: Payload) => Payload };

/**
 * Wraps the next docgen or story-docs provider, whichever way Storybook calls it.
 *
 * Storybook 11.0 calls a provider with one input and 11.1 with a list of them, expecting one settled result for each. The list is passed to the next provider in a single call, so that it still does the work its inputs share once.
 */
export function wrapProvider<Input, Payload>(
  next: unknown,
  prepare: (input: Input) => Promise<Prepared<Input, Payload>>
): (input: Input | readonly Input[]) => Promise<Payload | undefined | Settled<Payload>[]> {
  const single = async (input: Input): Promise<Payload | undefined> => {
    const prepared = await prepare(input);
    if ('payload' in prepared) return prepared.payload;
    const payload = await (next as SingleProvider<Input, Payload>)(prepared.input);
    return payload && prepared.finish ? prepared.finish(payload) : payload;
  };
  const batch = async (inputs: readonly Input[]): Promise<Settled<Payload>[]> => {
    const all = await Promise.allSettled(inputs.map(prepare));
    const passed = all.flatMap((prepared) =>
      prepared.status === 'fulfilled' && 'input' in prepared.value ? [prepared.value] : []
    );
    const results =
      passed.length > 0
        ? await (next as BatchProvider<Input, Payload>)(passed.map(({ input }) => input))
        : [];
    let index = 0;
    return all.map((prepared): Settled<Payload> => {
      if (prepared.status === 'rejected') return prepared;
      if ('payload' in prepared.value)
        return { status: 'fulfilled', value: prepared.value.payload };
      const { finish } = prepared.value;
      const result = results[index++] ?? { status: 'fulfilled', value: undefined };
      if (result.status === 'rejected' || !result.value || !finish) return result;
      try {
        return { status: 'fulfilled', value: finish(result.value) };
      } catch (reason) {
        return { status: 'rejected', reason };
      }
    });
  };
  return (input) =>
    Array.isArray(input) ? batch(input as readonly Input[]) : single(input as Input);
}
