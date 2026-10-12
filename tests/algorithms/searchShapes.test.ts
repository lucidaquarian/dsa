import { describe, expect, it } from 'vitest';
import { binarySearchAnswer } from '@/algorithms/searching/binarySearchAnswer';
import {
  generateCapacityInput,
  generatePeakInput,
  generateRotatedInput,
  rotated,
  type RotatedInput,
} from '@/algorithms/searching/input';
import { rotatedSearch } from '@/algorithms/searching/rotatedSearch';
import { ternarySearch } from '@/algorithms/searching/ternarySearch';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('Binary search on the answer', () => {
  /** Trying every capacity from the heaviest package upwards, which is what bisecting avoids. */
  const refCapacity = (weights: number[], days: number): number => {
    const fits = (cap: number): boolean => {
      let used = 1;
      let load = 0;
      for (const x of weights) {
        if (load + x > cap) {
          used++;
          load = 0;
        }
        load += x;
      }
      return used <= days;
    };
    const total = weights.reduce((a, b) => a + b, 0);
    for (let cap = Math.max(...weights); cap <= total; cap++) if (fits(cap)) return cap;
    return total;
  };

  it('agrees with trying every capacity in turn, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = binarySearchAnswer.generateInput(seed);
      expect(panel(binarySearchAnswer.run(input), 'capacity').answer, `seed ${seed}`).toBe(
        refCapacity(input.values, input.days),
      );
    }
  });

  /**
   * The answer is the boundary of a yes/no question, so it has to be checked from both
   * sides: the reported capacity must work, and one less must not. Off-by-one bugs in a
   * bisection over an answer space produce a number that is nearly right, which agreeing
   * with a reference on a handful of seeds can easily miss.
   */
  it('reports a capacity that fits, whose predecessor does not', () => {
    const fits = (weights: number[], days: number, cap: number): boolean => {
      let used = 1;
      let load = 0;
      for (const x of weights) {
        if (load + x > cap) {
          used++;
          load = 0;
        }
        load += x;
      }
      return used <= days;
    };
    for (let seed = 1; seed <= 8; seed++) {
      const input = generateCapacityInput(seed);
      const answer = Number(panel(binarySearchAnswer.run(input), 'capacity').answer);
      expect(fits(input.values, input.days, answer), `seed ${seed}: the answer fits`).toBe(true);
      if (answer > Math.max(...input.values))
        expect(fits(input.values, input.days, answer - 1), `seed ${seed}: one less does not`).toBe(
          false,
        );
    }
  });

  it('handles one day and as many days as packages', () => {
    const values = [3, 8, 2, 9, 4];
    expect(panel(binarySearchAnswer.run({ values, days: 1 }), 'capacity').answer).toBe(26);
    expect(panel(binarySearchAnswer.run({ values, days: 5 }), 'capacity').answer).toBe(9);
  });

  /** The whole point is bisecting the answer space rather than walking it. */
  it('tries a number of capacities that grows with the log of the range', () => {
    const small = Number(
      panel(binarySearchAnswer.run({ values: [1, 2, 3, 4, 5], days: 2 }), 'capacity')[
        'capacities tried'
      ],
    );
    const large = Number(
      panel(
        binarySearchAnswer.run({ values: Array.from({ length: 16 }, () => 20), days: 2 }),
        'capacity',
      )['capacities tried'],
    );
    expect(small, `${String(small)} tried on a range of 11`).toBeLessThan(6);
    expect(large, `${String(large)} tried on a range of 161`).toBeLessThan(10);
  });
});

describe('Ternary search', () => {
  it('finds the same peak as scanning every value, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = ternarySearch.generateInput(seed);
      const best = input.values.indexOf(Math.max(...input.values));
      expect(panel(ternarySearch.run(input), 'peak').at, `seed ${seed}`).toBe(best);
    }
  });

  it('finds a peak at either end of the range', () => {
    expect(panel(ternarySearch.run({ values: [9, 7, 5, 3, 1] }), 'peak').at).toBe(0);
    expect(panel(ternarySearch.run({ values: [1, 3, 5, 7, 9] }), 'peak').at).toBe(4);
  });

  it('copes with the shortest sequences', () => {
    expect(panel(ternarySearch.run({ values: [4, 9, 2] }), 'peak').at).toBe(1);
    expect(panel(ternarySearch.run({ values: [4, 9] }), 'peak').at).toBe(1);
    expect(panel(ternarySearch.run({ values: [7] }), 'peak').at).toBe(0);
  });

  /**
   * The bracket is a live claim about what is still in the running, and it is set at the top
   * of each round — so it can easily end up describing the range as it stood before the last
   * third was discarded, contradicting the greyed-out bars beside it.
   */
  it('finishes with a bracket that contains nothing it has already discarded', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const snapshot = last(ternarySearch.run(ternarySearch.generateInput(seed)));
      const span = snapshot.ranges.candidates;
      if (!span) continue;
      const muted = new Set(snapshot.highlights.find((h) => h.style === 'muted')?.indices ?? []);
      const [from, to] = span;
      for (let i = from; i <= to; i++)
        expect(muted.has(i), `seed ${seed}: index ${String(i)} is bracketed and discarded`).toBe(
          false,
        );
      expect(
        Number(panel(ternarySearch.run(ternarySearch.generateInput(seed)), 'peak').at),
      ).toBeGreaterThanOrEqual(from);
    }
  });

  /**
   * Each round discards a third, so the rounds grow with the log of the length. A version
   * that scanned would find every peak above and take a round per value.
   */
  it('takes rounds that grow with the log of the length', () => {
    const rounds = [12, 24, 48].map((n) => {
      const values = generatePeakInput(3, n).values;
      return Number(panel(ternarySearch.run({ values }), 'peak').rounds);
    });
    const [small = 0, , large = 0] = rounds;
    expect(large - small, `rounds were ${rounds.join(', ')}`).toBeLessThanOrEqual(4);
  });
});

describe('Search a rotated sorted array', () => {
  it('agrees with looking at every value, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = rotatedSearch.generateInput(seed);
      const at = rotated(input.values, input.by).indexOf(input.target);
      const result = panel(rotatedSearch.run(input), 'search');
      expect(result.found === true, `seed ${seed}`).toBe(at >= 0);
      if (at >= 0) expect(result.at, `seed ${seed}`).toBe(at);
    }
  });

  /**
   * A rotation of zero is a plain sorted array and a rotation of n−1 puts the drop at the
   * far end; both are the cases where a wrong "which half is sorted" test still looks right
   * on a middling rotation.
   */
  it('works at every rotation of the same array', () => {
    const values = [4, 11, 19, 23, 30, 38, 45, 52];
    for (let by = 0; by < values.length; by++) {
      const laid = rotated(values, by);
      for (const target of values) {
        const result = panel(rotatedSearch.run({ values, by, target }), 'search');
        expect(result.at, `by ${String(by)}, target ${String(target)}`).toBe(laid.indexOf(target));
      }
      expect(
        panel(rotatedSearch.run({ values, by, target: 99 }), 'search').found,
        `by ${String(by)}: a value that is not there`,
      ).not.toBe(true);
    }
  });

  /** Halving still has to happen: a version that scanned would answer every case above. */
  it('probes a number of times that grows with the log of the length', () => {
    const probes = [8, 16, 32].map((n) => {
      const values = Array.from({ length: n }, (_, i) => (i + 1) * 3);
      return Number(panel(rotatedSearch.run({ values, by: 3, target: 99 }), 'search').probes);
    });
    const [small = 0, , large = 0] = probes;
    expect(large - small, `probes were ${probes.join(', ')}`).toBeLessThanOrEqual(3);
  });
});

/**
 * The shape the rotated page opens by claiming.
 *
 * Rotating a sorted array of distinct values left by k lays out `sorted[k..n-1]` and then
 * `sorted[0..k-1]`: two ascending runs, so the array rises at every step except the one where
 * the indices wrap. That step is i = n − k when the rotation moves anything at all, which puts
 * it anywhere from the first index to the last, and there is no such step when the rotation
 * comes full circle. The narration used to say the values "rise, drop once, and rise again",
 * which asserts a rise before the drop — false on the stock seed, whose drop is at index 1 —
 * and a drop at all, false whenever `by` is a multiple of the length, which the schema admits.
 * So what is pinned is the descent count the reader can actually see, worked out here from the
 * definition, and then — only because no value in the trace records how many drops the sentence
 * claims — that the sentence does not promise a drop in an array measured to have none.
 */
describe('the shape the rotated array is said to have', () => {
  /** Where the array on screen steps down: read off the elements the renderer is handed. */
  const descents = (input: RotatedInput): number[] => {
    const shown = rotatedSearch.run(input).initial.elements.map((e) => e.value);
    return shown.flatMap((v, i) => (i > 0 && v < (shown[i - 1] ?? 0) ? [i] : []));
  };

  /**
   * The same thing from the definition rather than from the screen. `shown[i] = sorted[(i+k) % n]`
   * with `sorted` strictly ascending, so `shown[i-1] > shown[i]` only where `(i+k) % n` wraps to
   * zero — the single index n − k, and nowhere when k is zero.
   */
  const fromTheDefinition = (values: number[], by: number): number[] => {
    const n = values.length;
    const k = ((by % n) + n) % n;
    return k === 0 ? [] : [n - k];
  };

  /** The opening step: the one event anchored to line 2 of the listing that narrates the shape. */
  const opening = (input: RotatedInput): string => {
    const said = rotatedSearch
      .run(input)
      .events.flatMap((e) => (e.line === 2 && e.message !== undefined ? [e.message] : []));
    expect(said.length, `${String(said.length)} steps narrate line 2`).toBe(1);
    return said[0] ?? '';
  };

  it('steps down in the one place the rotation wraps, and nowhere at all when it does not', () => {
    for (const values of [
      [10, 20, 30],
      [4, 11, 19, 23, 30, 38, 45, 52],
      [2, 9, 14, 21, 27, 33, 40, 46, 55, 61, 70, 84],
    ])
      for (let by = 0; by <= 23; by++) {
        const label = `length ${String(values.length)}, by ${String(by)}`;
        const got = descents({ values, by, target: values[1] ?? 0 });
        expect(got, label).toEqual(fromTheDefinition(values, by));
        expect(got.length, `${label}: at most one drop`).toBeLessThanOrEqual(1);
      }
  });

  it('steps down at most once on every generated input', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = rotatedSearch.generateInput(seed);
      expect(descents(input), `seed ${seed}`).toEqual(fromTheDefinition(input.values, input.by));
    }
  });

  /**
   * The stock seed is the first thing a reader sees, and its drop is at the very first step, so
   * nothing rises ahead of it. A drop at index 1 is what "no ascent precedes it" means; narrowing
   * the generator to keep the drop away from the ends would fail here rather than quietly make
   * the old sentence true again.
   */
  it('reaches a drop with nothing rising before it, on the stock seed', () => {
    expect(descents(rotatedSearch.generateInput(4))).toEqual([1]);
  });

  /**
   * A rotation by a whole turn is the degenerate case: no drop anywhere, and the algorithm is
   * plain binary search. No seed reaches it — `generateRotatedInput` draws `by` from 1..size−1 —
   * but the schema's `by` range of [0, 23] admits a multiple of the length at every permitted
   * size, so a reader can type it. Here the wording is all there is to hold: the forbidden
   * phrasings are forbidden because the descent count measured a line above them is zero.
   */
  it('does not promise a drop in an array it has just laid out without one', () => {
    const input = { values: [10, 20, 30, 40, 50, 60], by: 6, target: 40 };
    expect(descents(input), 'a rotation by a whole turn steps down nowhere').toEqual([]);
    const said = opening(input);
    for (const claimed of [/drops? once/, /drops? exactly once/, /rises? again/])
      expect(said, `${said} promises a drop in an array with none`).not.toMatch(claimed);
    expect(said, said).toContain('at most one drop');
  });
});

describe.each([
  ['Binary search on the answer', binarySearchAnswer],
  ['Ternary search', ternarySearch],
  ['Rotated search', rotatedSearch],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });

  it('keeps no working highlight past the step that owns it', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = last(meta.run(meta.generateInput(seed)) as Trace<'array'>)
        .highlights.filter((h) => h.indices.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).not.toContain('compare');
    }
  });
});

describe('the generated inputs', () => {
  it('rises to a single peak and then falls', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { values } = generatePeakInput(seed);
      const at = values.indexOf(Math.max(...values));
      for (let i = 1; i <= at; i++)
        expect(values[i] ?? 0, `seed ${seed}: rising at ${String(i)}`).toBeGreaterThan(
          values[i - 1] ?? 0,
        );
      for (let i = at + 1; i < values.length; i++)
        expect(values[i] ?? 0, `seed ${seed}: falling at ${String(i)}`).toBeLessThan(
          values[i - 1] ?? 0,
        );
    }
  });

  it('rotates a sorted array so it drops exactly once', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const { values, by } = generateRotatedInput(seed);
      const laid = rotated(values, by);
      const drops = laid.filter((v, i) => i > 0 && v < (laid[i - 1] ?? 0)).length;
      expect(drops, `seed ${seed}`).toBe(1);
    }
  });
});
