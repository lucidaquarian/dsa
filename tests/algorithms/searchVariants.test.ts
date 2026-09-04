import { describe, expect, it } from 'vitest';
import { binarySearch } from '@/algorithms/searching/binarySearch';
import { exponentialSearch } from '@/algorithms/searching/exponentialSearch';
import { generateSearchInput } from '@/algorithms/searching/input';
import { interpolationSearch } from '@/algorithms/searching/interpolationSearch';
import { jumpSearch } from '@/algorithms/searching/jumpSearch';
import type { AlgorithmMeta } from '@/engine/registry';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.search?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const VARIANTS: [string, AlgorithmMeta][] = [
  ['Jump search', jumpSearch],
  ['Interpolation search', interpolationSearch],
  ['Exponential search', exponentialSearch],
];

describe.each(VARIANTS)('%s', (_name, meta: AlgorithmMeta) => {
  /** Looking at every value, which is what all three of these exist to avoid. */
  const refIndex = (values: number[], target: number): number => values.indexOf(target);

  it('agrees with looking at every value, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = generateSearchInput(seed, true);
      const result = panel(meta.run(input) as Trace<'array'>);
      const at = refIndex(input.values, input.target);
      expect(result.found === true, `seed ${seed}`).toBe(at >= 0);
      if (at >= 0) expect(result.at, `seed ${seed}`).toBe(at);
    }
  });

  it('finds a value at each end and reports a miss below and above the range', () => {
    const values = [3, 9, 14, 20, 27, 33, 41, 55];
    expect(panel(meta.run({ values, target: 3 }) as Trace<'array'>).at).toBe(0);
    expect(panel(meta.run({ values, target: 55 }) as Trace<'array'>).at).toBe(7);
    expect(panel(meta.run({ values, target: 1 }) as Trace<'array'>).found).not.toBe(true);
    expect(panel(meta.run({ values, target: 99 }) as Trace<'array'>).found).not.toBe(true);
    expect(panel(meta.run({ values, target: 21 }) as Trace<'array'>).found).not.toBe(true);
  });

  it('copes with one value and with two', () => {
    expect(panel(meta.run({ values: [7], target: 7 }) as Trace<'array'>).at).toBe(0);
    expect(panel(meta.run({ values: [7], target: 4 }) as Trace<'array'>).found).not.toBe(true);
    expect(panel(meta.run({ values: [7, 9], target: 9 }) as Trace<'array'>).at).toBe(1);
  });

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

/**
 * Each variant is worth having only because of how few values it looks at. Correctness alone
 * would pass a page that scanned the whole array, so the probe counts are what pin the shape
 * of each search.
 */
describe('how much each one looks at', () => {
  const rising = (n: number): number[] => Array.from({ length: n }, (_, i) => (i + 1) * 3);

  it('jump search looks at about twice the square root, not the whole array', () => {
    const values = rising(100);
    const probes = Number(panel(jumpSearch.run({ values, target: 291 })).probes);
    expect(probes, `${String(probes)} looks at 100 values`).toBeLessThanOrEqual(2 * 10 + 2);
    expect(probes).toBeGreaterThan(Math.log2(100));
  });

  it('interpolation search beats binary search on evenly spread values', () => {
    const values = rising(200);
    let interpolation = 0;
    let binary = 0;
    for (const target of [12, 300, 501, 600]) {
      interpolation += Number(panel(interpolationSearch.run({ values, target })).probes);
      binary += binaryProbes(values, target);
    }
    expect(interpolation, `${String(interpolation)} against ${String(binary)}`).toBeLessThan(
      binary,
    );
  });

  /**
   * The whole promise of exponential search is that the bound depends on where the answer is,
   * not how long the array is. A target near the front must stay cheap as the array grows.
   */
  it('exponential search costs the same for an early target however long the array', () => {
    const early = [100, 1000, 10000].map((n) =>
      Number(panel(exponentialSearch.run({ values: rising(n), target: 12 })).probes),
    );
    expect(new Set(early).size, `probes were ${early.join(', ')}`).toBe(1);
  });

  /** Binary search's own probe count, read off its trace, as the yardstick. */
  function binaryProbes(values: number[], target: number): number {
    return binarySearch
      .run({ values, target })
      .events.filter((e) => e.type === 'highlight' && e.style === 'compare').length;
  }
});
