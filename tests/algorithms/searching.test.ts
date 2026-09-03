import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { binarySearch } from '@/algorithms/searching/binarySearch';
import { linearSearch } from '@/algorithms/searching/linearSearch';
import type { SearchInput } from '@/algorithms/searching/types';
import type { AlgorithmMeta } from '@/engine/registry';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

/** Index reported as found by the trace, or -1 when the final highlights carry no `found`. */
function foundIndex(trace: Trace<'array'>): number {
  const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
  const found = last.highlights.find((h) => h.style === 'found');
  if (!found) return -1;
  expect(found.indices).toHaveLength(1);
  return found.indices[0] ?? -1;
}

function describeSearch(meta: AlgorithmMeta<'array', SearchInput>, sortedInput: boolean) {
  describe(meta.name, () => {
    it('reports the correct index for seeded inputs, including absent targets', () => {
      let present = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const input = meta.generateInput(seed);
        const expected = input.values.indexOf(input.target);
        if (expected >= 0) present++;
        expect(foundIndex(meta.run(input))).toBe(expected);
      }
      expect(present).toBeGreaterThan(5);
      expect(present).toBeLessThan(40);
    });

    it('reports the correct index for arbitrary inputs (property)', () => {
      const arb = fc
        .uniqueArray(fc.integer({ min: 1, max: 99 }), { maxLength: 40 })
        .map((values) => (sortedInput ? [...values].sort((a, b) => a - b) : values));
      fc.assert(
        fc.property(arb, fc.integer({ min: 1, max: 99 }), (values, target) => {
          expect(foundIndex(meta.run({ values, target }))).toBe(values.indexOf(target));
        }),
        { numRuns: 300 },
      );
    });

    it('references only real, executable source lines', () => {
      expectValidLineReferences(meta, meta.run(meta.generateInput(3)));
      expectValidLineReferences(meta, meta.run({ values: [1, 2, 3], target: 9 }));
    });

    it('marks the whole array as error when the target is absent', () => {
      const trace = meta.run({ values: [2, 4, 6], target: 5 });
      const last = trace.snapshots[trace.snapshots.length - 1];
      expect(last?.highlights.find((h) => h.style === 'error')?.indices).toEqual([0, 1, 2]);
    });

    it('handles an empty array', () => {
      expect(foundIndex(meta.run({ values: [], target: 1 }))).toBe(-1);
    });
  });
}

describeSearch(linearSearch, false);
describeSearch(binarySearch, true);

describe('binary search trace', () => {
  it('halves the candidate range each step', () => {
    const values = Array.from({ length: 16 }, (_, i) => i * 2);
    const trace = binarySearch.run({ values, target: 31 });
    const ranges = trace.events.filter((e) => e.type === 'range');
    expect(ranges.map((e) => (e.type === 'range' ? e.to - e.from + 1 : 0))).toEqual([
      16, 8, 4, 2, 1,
    ]);
  });

  it('accumulates discarded indices as muted, always outside the candidate range', () => {
    const values = Array.from({ length: 16 }, (_, i) => i * 2);
    const trace = binarySearch.run({ values, target: 31 });
    let previous = 0;
    for (const s of trace.snapshots) {
      const muted = s.highlights.find((h) => h.style === 'muted')?.indices ?? [];
      if (muted.length === 0 && previous > 0) break; // the final clear before the error highlight
      expect(muted.length).toBeGreaterThanOrEqual(previous);
      previous = muted.length;
      const range = s.ranges.candidates;
      if (range && muted.length > 0) {
        const [from, to] = range;
        for (const i of muted) expect(i < from || i > to).toBe(true);
      }
    }
    expect(previous).toBe(15);
  });

  it('generates sorted distinct inputs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { values } = binarySearch.generateInput(seed);
      expect(values).toEqual([...new Set(values)].sort((a, b) => a - b));
    }
  });
});

describe('registry', () => {
  it('lists searching after sorting', () => {
    expect(
      registry
        .byCategory()
        .map((g) => g.category)
        .slice(0, 2),
    ).toEqual(['sorting', 'searching']);
  });
});
