import { describe, expect, it } from 'vitest';
import { differenceArray } from '@/algorithms/arrays/differenceArray';
import { dynamicArray } from '@/algorithms/arrays/dynamicArray';
import { parseUpdates } from '@/algorithms/arrays/input';
import { prefixSums } from '@/algorithms/arrays/prefixSums';
import { staticArray } from '@/algorithms/arrays/staticArray';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;
const finalValues = (trace: Trace<'array'>): number[] => last(trace).elements.map((e) => e.value);

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('Static array', () => {
  /**
   * Write, then insert, then delete at the same index puts the array back where it started
   * apart from the one written value. Getting either shift direction wrong smears a value
   * across the array instead, which this catches without needing to inspect the steps.
   */
  it('leaves the array as it began except for the written slot, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = staticArray.generateInput(seed);
      const at = Math.min(Math.max(0, input.at), input.values.length - 1);
      const expected = [...input.values];
      expected[at] = input.value;
      expect(finalValues(staticArray.run(input)), `seed ${seed}`).toEqual(expected);
    }
  });

  it('ends at the length it started at', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = staticArray.generateInput(seed);
      expect(finalValues(staticArray.run(input)).length, `seed ${seed}`).toBe(input.values.length);
    }
  });

  /**
   * The cost of a middle insert is the whole lesson: it is the distance to the end, not a
   * constant. A page that quietly inserted without shifting would still finish correctly.
   */
  it('shifts once per value after the index, in both directions', () => {
    const values = [10, 20, 30, 40, 50, 60, 70, 80];
    for (const at of [0, 3, 6]) {
      const cost = panel(staticArray.run({ values, at, value: 99 }), 'cost');
      expect(cost['insert shifts'], `insert at ${String(at)}`).toBe(values.length - at);
      expect(cost['delete shifts'], `delete at ${String(at)}`).toBe(values.length - at);
    }
  });
});

describe('Dynamic array', () => {
  it('holds exactly the values pushed, in order, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = dynamicArray.generateInput(seed);
      expect(finalValues(dynamicArray.run(input)), `seed ${seed}`).toEqual(input.values);
    }
  });

  /**
   * Doubling is the claim, and the numbers are what back it: capacity is a power-of-two
   * multiple of where it started, and the copies stay under the number of pushes. A version
   * that grew by one each time would hold the same values and fail both.
   */
  it('doubles rather than nudging, and copies fewer values than it pushes', () => {
    for (const size of [5, 11, 20]) {
      const values = Array.from({ length: size }, (_, i) => i + 1);
      const store = panel(dynamicArray.run({ values, capacity: 1 }), 'store');
      const capacity = Number(store.capacity);
      expect(capacity, `size ${String(size)}: capacity covers the length`).toBeGreaterThanOrEqual(
        size,
      );
      expect(Math.log2(capacity) % 1, `size ${String(size)}: capacity is a doubling`).toBe(0);
      expect(capacity, `size ${String(size)}: and not wildly over`).toBeLessThan(size * 2);
      // the amortised claim: every doubling copies what all the earlier ones did plus one
      // more, so the copies total less than twice the pushes however many there are
      expect(Number(store.copies), `size ${String(size)}: copies stay under 2n`).toBeLessThan(
        2 * size,
      );
      expect(
        Number(store['copies per push']),
        `size ${String(size)}: so the average push is constant`,
      ).toBeLessThan(2);
    }
  });

  it('never resizes when the store already has room', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(panel(dynamicArray.run({ values, capacity: 8 }), 'store').resizes).toBe(0);
    expect(panel(dynamicArray.run({ values, capacity: 8 }), 'store').copies).toBe(0);
  });
});

describe('Prefix sums', () => {
  it('answers the range with the same total as adding it up directly, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = prefixSums.generateInput(seed);
      const trace = prefixSums.run(input);
      const direct = input.values.slice(input.from, input.to + 1).reduce((a, b) => a + b, 0);
      expect(panel(trace, 'query').answer, `seed ${seed}`).toBe(direct);
    }
  });

  it('builds a table of running totals that is one longer than the array', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = prefixSums.generateInput(seed);
      const table = last(prefixSums.run(input)).aux ?? [];
      expect(table.length, `seed ${seed}`).toBe(input.values.length + 1);
      expect(table[0], `seed ${seed}: nothing before the start`).toBe(0);
      let running = 0;
      for (let i = 0; i < input.values.length; i++) {
        running += input.values[i] ?? 0;
        expect(table[i + 1], `seed ${seed}: total after index ${String(i)}`).toBe(running);
      }
    }
  });

  it('answers a single index and the whole array', () => {
    const values = [4, 8, 15, 16, 23, 42];
    expect(panel(prefixSums.run({ values, from: 2, to: 2 }), 'query').answer).toBe(15);
    expect(panel(prefixSums.run({ values, from: 0, to: 5 }), 'query').answer).toBe(108);
  });
});

describe('Difference array', () => {
  /** Applying each update the slow way, which is what the two-write trick exists to avoid. */
  const refApply = (values: number[], text: string): number[] => {
    const out = [...values];
    for (const { from, to, delta } of parseUpdates(text, values.length))
      for (let i = from; i <= to; i++) out[i] = (out[i] ?? 0) + delta;
    return out;
  };

  it('agrees with applying every update value by value, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = differenceArray.generateInput(seed);
      expect(finalValues(differenceArray.run(input)), `seed ${seed}`).toEqual(
        refApply(input.values, input.updates),
      );
    }
  });

  it('records each update in two writes however wide the range is', () => {
    const values = Array.from({ length: 12 }, () => 0);
    for (const updates of ['0-11:+5', '0-11:+5, 2-3:-1', '4-4:+2, 0-9:+1, 3-8:-4']) {
      const cost = panel(differenceArray.run({ values, updates }), 'cost');
      expect(cost.touched, updates).toBe(2 * Number(cost.updates));
    }
  });

  it('handles a range that ends on the last index', () => {
    const values = [1, 1, 1, 1];
    expect(finalValues(differenceArray.run({ values, updates: '2-3:+7' }))).toEqual([1, 1, 8, 8]);
  });

  it('leaves the array alone when nothing parses', () => {
    const values = [3, 1, 4];
    expect(finalValues(differenceArray.run({ values, updates: 'nonsense' }))).toEqual(values);
    expect(finalValues(differenceArray.run({ values, updates: '5-9:+1' }))).toEqual(values);
  });
});

describe('the last frame', () => {
  const styles = (trace: Trace<'array'>): string[] =>
    last(trace)
      .highlights.filter((h) => h.indices.length > 0)
      .map((h) => h.style);

  it.each([
    ['Static array', staticArray],
    ['Dynamic array', dynamicArray],
    ['Prefix sums', prefixSums],
    ['Difference array', differenceArray],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta: AlgorithmMeta) => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = styles(meta.run(meta.generateInput(seed)) as Trace<'array'>);
      expect(left, `seed ${seed}`).not.toContain('compare');
      expect(left, `seed ${seed}`).not.toContain('swap');
    }
  });
});

describe.each([
  ['Static array', staticArray],
  ['Dynamic array', dynamicArray],
  ['Prefix sums', prefixSums],
  ['Difference array', differenceArray],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });
});
