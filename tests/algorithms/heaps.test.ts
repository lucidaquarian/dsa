import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { buildHeap } from '@/algorithms/heaps/buildHeap';
import { heapExtract } from '@/algorithms/heaps/heapExtract';
import { heapInsert } from '@/algorithms/heaps/heapInsert';
import { heapSort } from '@/algorithms/heaps/heapSort';
import { ARRAY_PANEL, TREE_PANEL, treeFromArray } from '@/algorithms/heaps/heapView';
import { heapify } from '@/algorithms/heaps/input';
import { reachable } from '@/engine/reducers/tree';
import type { ArraySnapshot, CompositeSnapshot, Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

function arr(s: CompositeSnapshot): ArraySnapshot {
  const p = s.panels.find((x) => x.name === ARRAY_PANEL);
  if (p?.kind !== 'array') throw new Error('array panel');
  return p.state;
}
function tree(s: CompositeSnapshot): TreeSnapshot {
  const p = s.panels.find((x) => x.name === TREE_PANEL);
  if (p?.kind !== 'tree') throw new Error('tree panel');
  return p.state;
}
function last(trace: Trace<'composite'>): CompositeSnapshot {
  return trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
}
const values = (s: CompositeSnapshot) => arr(s).elements.map((e) => e.value);
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);

function isMinHeap(a: number[]): boolean {
  return a.every((v, i) => i === 0 || (a[Math.floor((i - 1) / 2)] ?? 0) <= v);
}

/** In every snapshot the tree mirrors the array prefix it covers: values by index, and children at 2i+1 / 2i+2. */
function expectMirror(trace: Trace<'composite'>): void {
  for (const s of [trace.initial, ...trace.snapshots]) {
    const a = values(s);
    const t = tree(s);
    const ids = reachable(t);
    expect(ids.length).toBe(Object.keys(t.nodes).length);
    for (const id of ids) {
      const i = Number(id.slice(1));
      expect(t.nodes[id]?.value).toBe(a[i]);
      expect(t.nodes[id]?.left).toBe(`h${2 * i + 1}` in t.nodes ? `h${2 * i + 1}` : null);
      expect(t.nodes[id]?.right).toBe(`h${2 * i + 2}` in t.nodes ? `h${2 * i + 2}` : null);
    }
    if (ids.length > 0) expect(t.root).toBe('h0');
  }
}

const arb = fc.array(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 });

describe('heapify helper and treeFromArray', () => {
  it('produce a min-heap and a matching implicit tree', () => {
    fc.assert(
      fc.property(arb, (v) => {
        const h = heapify(v);
        expect(isMinHeap(h)).toBe(true);
        expect(sorted(h)).toEqual(sorted(v));
        const t = treeFromArray(h);
        expect(reachable(t)).toHaveLength(h.length);
      }),
      { numRuns: 200 },
    );
    expect(heapify([3, 1, 2], 'max')[0]).toBe(3);
  });
});

describe('Min-heap insert', () => {
  it('ends as a min-heap containing every value, with the tree mirroring the array throughout', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = heapInsert.generateInput(seed);
      const trace = heapInsert.run(input);
      expect(isMinHeap(values(last(trace)))).toBe(true);
      expect(sorted(values(last(trace)))).toEqual(sorted(input.values));
      expectMirror(trace);
    }
    fc.assert(
      fc.property(arb, (v) => {
        const trace = heapInsert.run({ values: v });
        expect(isMinHeap(values(last(trace)))).toBe(true);
        expect(sorted(values(last(trace)))).toEqual(sorted(v));
        expectMirror(trace);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(heapInsert, heapInsert.run(heapInsert.generateInput(2)));
  });
});

describe('Min-heap extract', () => {
  it('extracts every value in ascending order and empties the heap', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = heapExtract.generateInput(seed);
      const trace = heapExtract.run(input);
      expect(last(trace).auxiliary.extracted?.state).toEqual(sorted(input.values));
      expect(values(last(trace))).toEqual([]);
      expectMirror(trace);
    }
    fc.assert(
      fc.property(arb, (v) => {
        const trace = heapExtract.run({ values: v });
        expect(last(trace).auxiliary.extracted?.state).toEqual(sorted(v));
        expectMirror(trace);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(heapExtract, heapExtract.run(heapExtract.generateInput(3)));
    expectValidLineReferences(heapExtract, heapExtract.run({ values: [4] }));
  });
});

describe('Build min-heap', () => {
  it('turns any array into a min-heap in place', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = buildHeap.generateInput(seed);
      const trace = buildHeap.run(input);
      expect(isMinHeap(values(last(trace)))).toBe(true);
      expect(sorted(values(last(trace)))).toEqual(sorted(input.values));
      expectMirror(trace);
    }
    fc.assert(
      fc.property(arb, (v) => {
        const trace = buildHeap.run({ values: v });
        expect(isMinHeap(values(last(trace)))).toBe(true);
        expectMirror(trace);
      }),
      { numRuns: 100 },
    );
    expectValidLineReferences(buildHeap, buildHeap.run(buildHeap.generateInput(4)));
    expectValidLineReferences(buildHeap, buildHeap.run({ values: [1] }));
  });
});

describe('Heap sort', () => {
  it('sorts ascending, marks every index sorted, and shrinks the tree as the sorted tail grows', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = heapSort.generateInput(seed);
      const trace = heapSort.run(input);
      expect(values(last(trace))).toEqual(sorted(input.values));
      expect(arr(last(trace)).sorted).toEqual(input.values.map((_, i) => i));
      expectMirror(trace);
    }
    fc.assert(
      fc.property(arb, (v) => {
        const trace = heapSort.run({ values: v });
        expect(values(last(trace))).toEqual(sorted(v));
        expectMirror(trace);
      }),
      { numRuns: 100 },
    );
    const trace = heapSort.run({ values: [3, 1, 2] });
    expect(Object.keys(tree(last(trace)).nodes)).toHaveLength(1);
    expectValidLineReferences(heapSort, trace);
    expectValidLineReferences(heapSort, heapSort.run({ values: [1] }));
  });
});

describe('registry', () => {
  /**
   * Stated as the relation it is about — where these pages live — rather than as the exact
   * contents of the category, which a new heap page changes without anything being wrong.
   */
  it('lists heap algorithms under heap and heap sort under sorting', () => {
    const groups = registry.byCategory();
    const inHeap = groups.find((g) => g.category === 'heap')?.algorithms.map((a) => a.id) ?? [];
    expect(inHeap).toContain('heap-insert');
    expect(inHeap).toContain('heap-extract-min');
    expect(inHeap).toContain('build-heap');
    expect(inHeap).not.toContain('heap-sort');
    expect(groups.find((g) => g.category === 'sorting')?.algorithms.map((a) => a.id)).toContain(
      'heap-sort',
    );
  });
});
