import { describe, expect, it } from 'vitest';
import { binarySearch } from '@/algorithms/searching/binarySearch';
import { exponentialSearch } from '@/algorithms/searching/exponentialSearch';
import { generateSearchInput } from '@/algorithms/searching/input';
import { interpolationSearch } from '@/algorithms/searching/interpolationSearch';
import { jumpSearch } from '@/algorithms/searching/jumpSearch';
import type { SearchInput } from '@/algorithms/searching/types';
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

/**
 * The equation jump search opens with.
 *
 * The page states its block size as an equation, and √n is not the size it uses: line 2 of the
 * listing floors the root, while the sentence printed "in blocks of √15 = 3" — an equation that
 * is simply false, since √15 is 3.87… . The floor brackets are the whole repair, so what is
 * pinned is that the sentence and the code agree on the number, measured against a root this
 * test works out for itself rather than one read back off the page.
 */
describe('the block size jump search opens with', () => {
  /** ⌊√n⌋ straight from the definition: the largest r with r² ≤ n. No rounding to argue over. */
  const floorRoot = (n: number): number => {
    let r = 0;
    while ((r + 1) * (r + 1) <= n) r++;
    return r;
  };

  /** The one sentence that states the block size. A run emits it once, before the first block. */
  const blockSentence = (input: SearchInput, label: string): string => {
    const said = jumpSearch
      .run(input)
      .events.flatMap((e) => (e.message === undefined ? [] : [e.message]))
      .filter((m) => m.includes('blocks of'));
    expect(said.length, `${label}: ${String(said.length)} sentences name the block size`).toBe(1);
    return said[0] ?? '';
  };

  const expectAgreesWithTheCode = (input: SearchInput, label: string): void => {
    const message = blockSentence(input, label);
    const stated = /⌊√(\d+)⌋ = (\d+)/.exec(message);
    expect(stated, `${label}: ${message}`).not.toBeNull();
    const [, size, step] = stated ?? [];
    expect(Number(size), `${label}: ${message}`).toBe(input.values.length);
    expect(Number(step), `${label}: ${message}`).toBe(floorRoot(input.values.length));
    // The regressed form equated an unfloored root with the floored step — "√15 = 3" — so an
    // equation on a bare root is the shape that must not come back.
    expect(message, label).not.toMatch(/√\d+\s*=/);
  };

  it('agrees with the floored root on the seeds a reader lands on', () => {
    // Measured: the generator fixes the size at 15 values for every seed, and 15 is not a
    // perfect square, so each of these three printed the false equation before the floor.
    for (const seed of [1, 4, 9]) {
      expectAgreesWithTheCode(generateSearchInput(seed, true), `seed ${String(seed)}`);
    }
  });

  it('agrees for every array length the schema allows', () => {
    // A perfect square reads true either way (√16 = 4 is no lie), so the lengths in between are
    // where the claim can be wrong; the schema allows 1 to 40 values and all of them are run.
    for (let n = 1; n <= 40; n++) {
      const values = Array.from({ length: n }, (_, i) => (i + 1) * 2);
      expectAgreesWithTheCode({ values, target: n * 2 + 1 }, `${String(n)} values`);
    }
  });
});
