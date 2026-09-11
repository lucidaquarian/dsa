import { describe, expect, it } from 'vitest';
import { dutchFlag } from '@/algorithms/arrays/dutchFlag';
import { generateFlagInput } from '@/algorithms/arrays/input';
import { majorityVote } from '@/algorithms/arrays/majorityVote';
import { rotateCyclic } from '@/algorithms/arrays/rotateCyclic';
import { rotateReversal } from '@/algorithms/arrays/rotateReversal';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;
const finalValues = (trace: Trace<'array'>): number[] => last(trace).elements.map((e) => e.value);

const result = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Sorting the three values outright, which is what the one-pass partition exists to avoid. */
const refFlag = (values: number[]): number[] => [...values].sort((a, b) => a - b);

/** Building the answer in a second array, which is what rotating in place exists to avoid. */
const refRotate = (values: number[], by: number): number[] => {
  const n = values.length;
  if (n === 0) return [];
  const k = ((by % n) + n) % n;
  return values.map((_, i) => values[(i + k) % n] ?? 0);
};

/** A tally per value, which is what one counter exists to avoid. */
const refMajority = (values: number[]): number | null => {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const [v, c] of counts) if (c * 2 > values.length) return v;
  return null;
};

describe('Dutch national flag', () => {
  it('lands on the sorted order, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = dutchFlag.generateInput(seed);
      expect(finalValues(dutchFlag.run(input)), `seed ${seed}`).toEqual(refFlag(input.values));
    }
  });

  it('keeps the same multiset it started with', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = dutchFlag.generateInput(seed);
      const out = finalValues(dutchFlag.run(input));
      for (const v of [1, 2, 3])
        expect(out.filter((x) => x === v).length, `seed ${seed}: count of ${v}`).toBe(
          input.values.filter((x) => x === v).length,
        );
    }
  });

  /**
   * The partition ends with `mid` one past `hi` — that is how it knows it is done — so an array
   * of all lows walks `mid` to `n` and an array of all highs walks `hi` to -1. The tracer
   * validates the index it is handed, so both threw: `[1,1,1]` raised "Array index 3 out of
   * bounds (length 3)" and `[3,3,3]` raised index -1. Every one of these is legal under the
   * page's own schema, on a page labelled "Values (1, 2 or 3)", where typing three of the same
   * is the obvious first thing to try.
   */
  it('survives an array that walks a pointer off either end', () => {
    for (const values of [
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
      [1, 1, 2],
      [2, 3, 3],
      [1, 1, 1, 1, 1],
    ]) {
      const label = values.join(',');
      expect(() => dutchFlag.run({ values }), label).not.toThrow();
      expect(finalValues(dutchFlag.run({ values })), label).toEqual(refFlag(values));
    }
  });

  it('shows a pointer only while it is still on the array', () => {
    // The fix is to stop drawing a pointer that has left, not to stop the pointer leaving.
    const trace = dutchFlag.run({ values: [1, 1, 1] });
    const last = trace.snapshots[trace.snapshots.length - 1];
    for (const [name, index] of Object.entries(last?.pointers ?? {})) {
      expect(index, `${name} is on the array`).toBeGreaterThanOrEqual(0);
      expect(index, `${name} is on the array`).toBeLessThan(3);
    }
  });

  /**
   * The whole point is one pass, not a sort. A version that sorted would agree on every
   * answer above, so only the number of steps can tell them apart.
   */
  it('takes a number of steps that grows with n, not with n log n or worse', () => {
    const counts = [8, 16, 32].map(
      (size) => dutchFlag.run(generateFlagInput(1, size)).events.length,
    );
    const [small = 1, , large = 1] = counts;
    expect(large / small, `${String(small)} then ${String(large)} steps`).toBeLessThan(6);
  });

  it('reports band sizes that match the array it produced', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const trace = dutchFlag.run(dutchFlag.generateInput(seed));
      const out = finalValues(trace);
      const bands = result(trace, 'bands');
      expect(bands.low, `seed ${seed}`).toBe(out.filter((v) => v === 1).length);
      expect(bands.middle, `seed ${seed}`).toBe(out.filter((v) => v === 2).length);
      expect(bands.high, `seed ${seed}`).toBe(out.filter((v) => v === 3).length);
    }
  });
});

describe.each([
  ['reversal', rotateReversal],
  ['cyclic replacement', rotateCyclic],
])('Array rotation by %s', (_name, meta: AlgorithmMeta) => {
  it('agrees with building the rotation in a second array, across seeds', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = meta.generateInput(seed) as { values: number[]; by: number };
      const out = finalValues(meta.run(input) as Trace<'array'>);
      expect(out, `seed ${seed}: by ${String(input.by)}`).toEqual(
        refRotate(input.values, input.by),
      );
    }
  });

  it('handles a shift of zero and a shift of a whole turn', () => {
    const values = [5, 9, 2, 7, 4, 1];
    for (const by of [0, values.length, values.length * 2]) {
      const out = finalValues(meta.run({ values, by }) as Trace<'array'>);
      expect(out, `by ${String(by)}`).toEqual(values);
    }
  });

  it('rotates by one and by all-but-one', () => {
    const values = [5, 9, 2, 7, 4, 1];
    expect(finalValues(meta.run({ values, by: 1 }) as Trace<'array'>)).toEqual([9, 2, 7, 4, 1, 5]);
    expect(finalValues(meta.run({ values, by: 5 }) as Trace<'array'>)).toEqual([1, 5, 9, 2, 7, 4]);
  });
});

describe('Array rotation by reversal', () => {
  /**
   * The three reversals are what this page is for, and their cost is the reason the cyclic
   * page exists at all: about n writes more. A version that quietly copied through a second
   * array would rotate correctly and report nothing like this.
   */
  it('writes about twice per value, which is what the cyclic version undercuts', () => {
    const values = Array.from({ length: 12 }, (_, i) => i + 1);
    for (const by of [1, 5, 7]) {
      const reversal = result(rotateReversal.run({ values, by }), 'rotation');
      const cyclic = result(rotateCyclic.run({ values, by }), 'cycles');
      expect(Number(reversal.writes), `by ${String(by)}`).toBeGreaterThan(Number(cyclic.placed));
      expect(Number(reversal.writes), `by ${String(by)}`).toBeLessThanOrEqual(2 * values.length);
    }
  });
});

describe('Array rotation by cyclic replacement', () => {
  /**
   * The cycle count is the reason this algorithm is interesting: starting at index 0 and
   * following the hops does not always reach every index. A version that quietly restarted
   * everywhere would still rotate correctly, so the answers cannot show it.
   */
  it('walks exactly gcd(n, k) cycles and writes each value once', () => {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const values = Array.from({ length: 12 }, (_, i) => i + 1);
    for (const by of [1, 4, 6, 8, 9]) {
      const trace = rotateCyclic.run({ values, by });
      const state = result(trace, 'cycles');
      expect(state.cycles, `by ${String(by)}`).toBe(gcd(12, by));
      expect(state.placed, `by ${String(by)}: every value written once`).toBe(12);
    }
  });
});

describe('Boyer-Moore majority vote', () => {
  it('agrees with a tally per value, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = majorityVote.generateInput(seed);
      const trace = majorityVote.run(input);
      const ref = refMajority(input.values);
      expect(result(trace, 'tally').majority, `seed ${seed}`).toBe(ref ?? 'none');
    }
  });

  /**
   * The seeds have to include both outcomes or the second pass is never exercised, and a
   * page that always answered with the surviving candidate would pass anyway.
   */
  it('meets both outcomes across the seeds it generates', () => {
    const outcomes = new Set<boolean>();
    for (let seed = 1; seed <= 10; seed++)
      outcomes.add(refMajority(majorityVote.generateInput(seed).values) !== null);
    expect(outcomes, 'seeds should produce arrays with and without a majority').toEqual(
      new Set([true, false]),
    );
  });

  it('refuses a candidate that only survived the cancelling', () => {
    // three values, none of them more than half: the vote leaves 3 standing, the count rejects it
    const trace = majorityVote.run({ values: [1, 2, 3, 3] });
    expect(result(trace, 'tally').majority).toBe('none');
    expect(result(trace, 'tally').seen).toBe(2);
  });

  it('finds a majority sitting on exactly half plus one', () => {
    const trace = majorityVote.run({ values: [4, 4, 4, 1, 2] });
    expect(result(trace, 'tally').majority).toBe(4);
  });
});

describe('the last frame', () => {
  const styles = (trace: Trace<'array'>): string[] =>
    last(trace)
      .highlights.filter((h) => h.indices.length > 0)
      .map((h) => h.style);

  it.each([
    ['Rotation by reversal', rotateReversal],
    ['Cyclic rotation', rotateCyclic],
    ['Majority vote', majorityVote],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta: AlgorithmMeta) => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = styles(meta.run(meta.generateInput(seed)) as Trace<'array'>);
      expect(left, `seed ${seed}`).not.toContain('compare');
      expect(left, `seed ${seed}`).not.toContain('active');
    }
  });

  /**
   * The flag page is the exception: there `swap`, `muted` and `compare` are the three bands
   * themselves, not passing actions, so the finished screen should be exactly those three
   * covering every index once — no gap, no overlap and nothing else left marked.
   */
  it('Dutch flag ends as three bands that tile the array exactly once', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const trace = dutchFlag.run(dutchFlag.generateInput(seed));
      const out = finalValues(trace);
      const bands = new Map(last(trace).highlights.map((h) => [h.style, h.indices]));
      expect([...bands.keys()].sort(), `seed ${seed}`).toEqual(['compare', 'muted', 'swap']);
      const covered = [...bands.values()].flat().sort((a, b) => a - b);
      expect(covered, `seed ${seed}: every index in exactly one band`).toEqual(
        out.map((_, i) => i),
      );
      for (const [style, value] of [
        ['swap', 1],
        ['muted', 2],
        ['compare', 3],
      ] as const)
        for (const i of bands.get(style) ?? [])
          expect(out[i], `seed ${seed}: index ${String(i)} is in the wrong band`).toBe(value);
    }
  });
});

describe.each([
  ['Dutch flag', dutchFlag],
  ['Rotation by reversal', rotateReversal],
  ['Cyclic rotation', rotateCyclic],
  ['Majority vote', majorityVote],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });
});
