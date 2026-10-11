import { describe, expect, it } from 'vitest';
import { bucketSort } from '@/algorithms/sorting/bucketSort';
import { countingSort } from '@/algorithms/sorting/countingSort';
import { digitAt, digitsIn } from '@/algorithms/sorting/distribution';
import { radixMsd } from '@/algorithms/sorting/radixMsd';
import { radixSort } from '@/algorithms/sorting/radixSort';
import type { SortInput } from '@/algorithms/sorting/types';
import type { AlgorithmMeta } from '@/engine/registry';
import { sourceLines } from '@/engine/registry';
import type { GridSnapshot, Trace } from '@/engine/trace';
import { describeSortingAlgorithm, expectValidLineReferences } from './harness';

describeSortingAlgorithm(countingSort);

/** The values panel of a composite trace, at its last frame. */
const finalArray = (trace: Trace<'composite'>): number[] => {
  const snapshot = trace.snapshots.at(-1) ?? trace.initial;
  const panel = snapshot.panels.find((p) => p.kind === 'array');
  return (panel?.state?.elements ?? []).map((e) => e.value);
};

const finalGrid = (trace: Trace<'composite'>): GridSnapshot => {
  const snapshot = trace.snapshots.at(-1) ?? trace.initial;
  const panel = snapshot.panels.find((p) => p.kind === 'grid');
  if (!panel) throw new Error('no grid panel');
  return panel.state;
};

const panel = (trace: Trace<'composite'>, name: string): Record<string, unknown> => {
  const snapshot = trace.snapshots.at(-1) ?? trace.initial;
  const state = snapshot.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const COMPOSITES: [string, AlgorithmMeta<'composite', SortInput>][] = [
  ['Bucket sort', bucketSort],
  ['Radix sort (LSD)', radixSort],
  ['Radix sort (MSD)', radixMsd],
];

describe.each(COMPOSITES)('%s', (_name, meta) => {
  it('sorts seeded inputs, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = meta.generateInput(seed);
      expect(finalArray(meta.run(input)), `seed ${seed}`).toEqual(
        [...input.values].sort((a, b) => a - b),
      );
    }
  });

  it('sorts values that all land in one place, and values already in order', () => {
    expect(finalArray(meta.run({ values: [7, 7, 7, 7] }))).toEqual([7, 7, 7, 7]);
    expect(finalArray(meta.run({ values: [1, 2, 3, 4, 5] }))).toEqual([1, 2, 3, 4, 5]);
    expect(finalArray(meta.run({ values: [5, 4, 3, 2, 1] }))).toEqual([1, 2, 3, 4, 5]);
  });

  it('is a permutation of what it was given', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const input = meta.generateInput(seed);
      expect(
        [...finalArray(meta.run(input))].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual([...input.values].sort((a, b) => a - b));
    }
  });

  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });

  /**
   * Grids have fixed dimensions, so a bucket that overflowed the grid it was drawn into would
   * silently drop values from the picture while the answer stayed right. The buckets are
   * sized from the actual distribution before anything is drawn, and this checks the sizing
   * was wide enough on every seed.
   */
  it('never needs a bucket wider than the grid it was given', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = meta.run(meta.generateInput(seed));
      const grid = finalGrid(trace);
      for (const event of trace.events) {
        if (event.type !== 'panels') continue;
        for (const inner of event.events)
          if (inner.kind === 'grid' && inner.event.type === 'setCell')
            expect(
              inner.event.col,
              `seed ${seed}: wrote past column ${String(grid.cols - 1)}`,
            ).toBeLessThan(grid.cols);
      }
    }
  });
});

describe('Counting sort', () => {
  it('never compares two values', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const trace = countingSort.run(countingSort.generateInput(seed));
      expect(
        trace.events.filter((e) => e.type === 'compare'),
        `seed ${seed}`,
      ).toHaveLength(0);
    }
  });

  /**
   * Stability is the reason the placement loop runs backwards, and it cannot be seen in the
   * values alone — equal numbers are indistinguishable. The element ids can tell them apart.
   */
  it('keeps equal values in the order they arrived', () => {
    const values = [3, 1, 3, 1, 2, 3];
    const trace = countingSort.run({ values });
    const before = trace.initial.elements.map((e) => e.id);
    const after = (trace.snapshots.at(-1) ?? trace.initial).elements.map((e) => e.id);
    // ids stay put and values move, so stability is read off the original index of each value
    expect(after).toEqual(before);
    expect((trace.snapshots.at(-1) ?? trace.initial).elements.map((e) => e.value)).toEqual(
      [...values].sort((a, b) => a - b),
    );
  });

  /**
   * After the prefix-sum pass a counter holds how many values are at or below it, which is one
   * place past where the last of those values goes — which is why the placing loop decrements
   * before it writes. A sentence calling the running total the position itself would send a
   * reader who believed it one past the end of the output for the largest value.
   */
  it('narrates the running total as one place past the position, not the position', () => {
    const messages = countingSort.run({ values: [2, 0, 2, 1] }).events.map((e) => e.message ?? '');
    // the page's own two numbers for the value 2: its running total, then where it places it
    expect(messages).toContain('Running total up to 2: 4.');
    expect(messages).toContain('2 belongs at index 3.');
    const explanation = messages.find((m) => m.includes('number of values at or below it'));
    expect(explanation, 'the prefix-sum pass is no longer explained').toBeDefined();
    expect(explanation).toContain('one place past where the last of those values belongs');
  });

  it('reports the counters it needed, which is what makes the range matter', () => {
    const trace = countingSort.run({ values: [0, 5, 9, 2] });
    const state = (trace.snapshots.at(-1) ?? trace.initial).auxiliary.counts?.state as Record<
      string,
      unknown
    >;
    expect(state['smallest value']).toBe(0);
    expect(state['largest value']).toBe(9);
    expect(state['counters needed']).toBe(10);
    // the counters follow the range, not the largest value: distant but narrow costs little
    const narrow = countingSort.run({ values: [500, 502, 501, 500] });
    const state2 = (narrow.snapshots.at(-1) ?? narrow.initial).auxiliary.counts?.state as Record<
      string,
      unknown
    >;
    expect(state2['counters needed']).toBe(3);
  });
});

describe('Radix sort', () => {
  it('takes one pass per digit of the largest value', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = radixSort.generateInput(seed);
      expect(panel(radixSort.run(input), 'work').passes, `seed ${seed}`).toBe(
        digitsIn(input.values),
      );
    }
  });

  /**
   * LSD radix is only correct because each pass is stable. After sorting on the units digit,
   * the array must be in order by units; after the tens pass, in order by the last two
   * digits. A pass that shuffled equal digits would still finish sorted on many inputs.
   */
  it('is in order by the digits seen so far, after every pass', () => {
    const input = radixSort.generateInput(3);
    const trace = radixSort.run(input);
    const passes = digitsIn(input.values);
    // read the values panel at each point the trace finished writing a pass back
    const states: number[][] = [];
    for (const snapshot of trace.snapshots) {
      const p = snapshot.panels.find((x) => x.kind === 'array');
      states.push((p?.state?.elements ?? []).map((e) => e.value));
    }
    const keyAfter = (v: number, place: number): number => v % 10 ** (place + 1);
    for (let place = 0; place < passes; place++) {
      const ordered = states.some((s) =>
        s.every((v, i) => i === 0 || keyAfter(s[i - 1] ?? 0, place) <= keyAfter(v, place)),
      );
      expect(ordered, `no frame was in order by the last ${String(place + 1)} digits`).toBe(true);
    }
  });

  it('uses ten buckets whatever the values are', () => {
    expect(panel(radixSort.run({ values: [1, 2, 3, 4] }), 'work').buckets).toBe(10);
    expect(panel(radixSort.run({ values: [999, 1, 500, 42] }), 'work').buckets).toBe(10);
  });
});

describe('the code shown beside radix sort', () => {
  /**
   * The displayed loop ran `place` from 1 up to and including `maxDigits(a)`, while the
   * `digitAt` it calls is 0-based (place 0 is the units), the page's own pseudocode reads
   * `for place <- 0 to digits(max(a)) - 1`, and the run narrates its first pass as the units
   * digit. As shown the listing therefore never examined the units digit at all and spent its
   * last pass on a digit that is always zero: transcribed into a file it is a broken sort,
   * even though the animation beside it is right. The pins find the loop header by text rather
   * than by number so re-wrapping the listing cannot drift them, and the second one reads the
   * bounds off that header and executes the listing's body over exactly that range — so the
   * listing is judged by what it computes against a reference sorted here, not by a string.
   */
  const loopLine = sourceLines(radixSort.source.ts)[1] ?? '';

  it('counts digit places from the units up, as digitAt and the pseudocode do', () => {
    expect(loopLine).toMatch(/place = 0/);
    expect(loopLine).toMatch(/place < maxDigits\(a\)/);
  });

  /**
   * `[128, 125, 3]` agrees on every digit above the units and differs in the units, which is
   * the only shape a loop that skips the units digit gets wrong — none of the generated seeds
   * happens to contain such a pair, so both inputs here are hand-made.
   */
  it('sorts correctly when executed over the range of places it displays', () => {
    const from = Number(/place = (\d+)/.exec(loopLine)?.[1] ?? NaN);
    const bound = /place (<=?) maxDigits/.exec(loopLine)?.[1] ?? '';
    expect(Number.isInteger(from), `no starting place in "${loopLine}"`).toBe(true);
    expect(['<', '<='], `no loop bound in "${loopLine}"`).toContain(bound);
    for (const values of [
      [128, 125, 3],
      [521, 527, 523, 99],
    ]) {
      // the listing's body, verbatim, with the repo's own digit helpers
      const last = bound === '<=' ? digitsIn(values) : digitsIn(values) - 1;
      let a = [...values];
      for (let place = from; place <= last; place++) {
        const buckets: number[][] = Array.from({ length: 10 }, () => []);
        for (const v of a) buckets[digitAt(v, place)]?.push(v);
        a = buckets.flat();
      }
      expect(a, `the listing, run as shown, on [${values.join(', ')}]`).toEqual(
        [...values].sort((x, y) => x - y),
      );
    }
  });
});

describe('Radix sort by most significant digit', () => {
  /**
   * The point of starting at the top is that it can stop early: values that differ on the
   * first digit are never looked at again. So the recursion must not always run to the
   * bottom — on values with distinct leading digits, one level should settle it.
   */
  it('stops as soon as a group is settled, rather than always reaching the last digit', () => {
    const distinct = radixMsd.run({ values: [100, 200, 300, 400, 500] });
    expect(panel(distinct, 'work')['levels deep']).toBeLessThanOrEqual(2);
    const shared = radixMsd.run({ values: [111, 112, 113, 114] });
    expect(Number(panel(shared, 'work')['levels deep'])).toBeGreaterThan(
      Number(panel(distinct, 'work')['levels deep']),
    );
  });

  it('agrees with the least significant version on the same values', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const values = radixSort.generateInput(seed).values;
      expect(finalArray(radixMsd.run({ values })), `seed ${seed}`).toEqual(
        finalArray(radixSort.run({ values })),
      );
    }
  });
});

describe('the digit helpers', () => {
  it('reads digits from the units upwards', () => {
    expect(digitAt(472, 0)).toBe(2);
    expect(digitAt(472, 1)).toBe(7);
    expect(digitAt(472, 2)).toBe(4);
    expect(digitAt(472, 3)).toBe(0);
  });

  it('counts the digits of the largest value, and treats zero as one digit', () => {
    expect(digitsIn([5, 40, 999])).toBe(3);
    expect(digitsIn([0])).toBe(1);
    expect(digitsIn([7])).toBe(1);
  });
});
