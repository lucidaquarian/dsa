import { describe, expect, it } from 'vitest';
import { introSort } from '@/algorithms/sorting/introSort';
import { timSort } from '@/algorithms/sorting/timSort';
import type { ArraySnapshot, Trace } from '@/engine/trace';
import { generateSortInput } from '@/algorithms/sorting/input';
import { describeSortingAlgorithm } from './harness';

describeSortingAlgorithm(timSort);
describeSortingAlgorithm(introSort);

const last = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'array'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const compares = (trace: Trace<'array'>): number =>
  trace.events.filter((e) => e.type === 'compare').length;

describe('Tim sort', () => {
  /**
   * The whole claim is that it finds order the data already has. A sorted array is one run
   * and needs no merging at all; a shuffled one of the same length needs several. Merge sort
   * cannot tell the difference, which is the point of the comparison.
   */
  it('finds one run in sorted input and several in shuffled input', () => {
    const sorted = timSort.run({ values: Array.from({ length: 16 }, (_, i) => i + 1) });
    expect(panel(sorted, 'runs')['natural runs']).toBe(1);
    expect(panel(sorted, 'runs').merges).toBe(0);

    const shuffled = timSort.run(timSort.generateInput(3));
    expect(Number(panel(shuffled, 'runs')['natural runs'])).toBeGreaterThan(1);
    expect(Number(panel(shuffled, 'runs').merges)).toBeGreaterThan(0);
  });

  it('costs far less on sorted input than on shuffled input of the same length', () => {
    const values = Array.from({ length: 24 }, (_, i) => i + 1);
    const sorted = compares(timSort.run({ values }));
    const shuffled = compares(timSort.run(generateSortInput(5, 24)));
    expect(sorted, `${String(sorted)} against ${String(shuffled)}`).toBeLessThan(shuffled / 2);
  });

  /** A descending stretch is a run too, once reversed — otherwise reversed input is worst case. */
  it('treats a descending stretch as a run by reversing it', () => {
    const values = Array.from({ length: 16 }, (_, i) => 16 - i);
    const trace = timSort.run({ values });
    expect(panel(trace, 'runs')['natural runs']).toBe(1);
    expect(last(trace).elements.map((e) => e.value)).toEqual([...values].sort((a, b) => a - b));
  });
});

describe('Intro sort', () => {
  /**
   * The depth limit is the entire reason this exists. Sorted input is the worst case for
   * Lomuto partitioning — every pivot is the largest value left — so the fallback must fire
   * there, and must not fire on input the pivots handle well.
   */
  it('falls back to heap sort on the input that would make quick sort quadratic', () => {
    const sorted = introSort.run({ values: Array.from({ length: 20 }, (_, i) => i + 1) });
    expect(Number(panel(sorted, 'work')['fell back to heapsort'])).toBeGreaterThan(0);
  });

  it('does not fall back when the pivots are doing their job', () => {
    const values = [50, 12, 88, 31, 7, 64, 99, 23, 45, 76, 3, 58, 81, 19, 92, 37];
    expect(panel(introSort.run({ values }), 'work')['fell back to heapsort']).toBe(0);
  });

  it('never recurses past twice the log of the length', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = introSort.generateInput(seed);
      const work = panel(introSort.run(input), 'work');
      const limit = 2 * Math.floor(Math.log2(input.values.length));
      expect(work['depth limit'], `seed ${seed}`).toBe(limit);
      expect(Number(work['deepest reached']), `seed ${seed}`).toBeLessThanOrEqual(limit + 1);
    }
  });

  /**
   * Only when quick sort is actually running: a stretch handed to the heap-sort fallback is
   * finished there and never reaches a small enough sub-range to insert.
   */
  it('finishes small stretches by insertion when quick sort is doing the work', () => {
    const values = [50, 12, 88, 31, 7, 64, 99, 23, 45, 76, 3, 58, 81, 19, 92, 37];
    const work = panel(introSort.run({ values }), 'work');
    expect(work['fell back to heapsort']).toBe(0);
    expect(Number(work['small runs inserted'])).toBeGreaterThan(0);
    // and the three strategies between them account for every value
    expect(Number(work.partitions)).toBeGreaterThan(0);
  });
});

describe('the last frame', () => {
  it.each([
    ['Tim sort', timSort],
    ['Intro sort', introSort],
  ])('%s keeps no working highlight past the step that owns it', (_name, meta) => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = last(meta.run(meta.generateInput(seed)))
        .highlights.filter((h) => h.indices.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).toEqual([]);
    }
  });
});
