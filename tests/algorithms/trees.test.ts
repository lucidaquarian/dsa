import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { bstDelete } from '@/algorithms/trees/bstDelete';
import { bstInsert } from '@/algorithms/trees/bstInsert';
import { bstSearch } from '@/algorithms/trees/bstSearch';
import { bstTraversal } from '@/algorithms/trees/bstTraversal';
import type { TraversalOrder } from '@/algorithms/trees/input';
import { inorder, reachable } from '@/engine/reducers/tree';
import type { NodeValue, Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

function last(trace: Trace<'tree'>): TreeSnapshot {
  return trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
}

/** BST invariant: an in-order walk from the root never decreases. */
function expectBstInvariant(trace: Trace<'tree'>): void {
  for (const s of [trace.initial, ...trace.snapshots]) {
    const values = inorder(s).map(Number);
    for (let i = 1; i < values.length; i++)
      expect(values[i]).toBeGreaterThanOrEqual(values[i - 1] ?? 0);
    for (const id of Object.values(s.pointers)) expect(s.nodes[id]).toBeDefined();
    const ids = reachable(s);
    expect(new Set(ids).size).toBe(ids.length);
  }
}

const distinct = fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 });
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);

function reference(values: number[], order: TraversalOrder): number[] {
  interface N {
    v: number;
    l: N | null;
    r: N | null;
  }
  let root: N | null = null;
  for (const v of values) {
    const node: N = { v, l: null, r: null };
    if (!root) {
      root = node;
      continue;
    }
    let cur = root;
    for (;;) {
      if (v < cur.v) {
        if (!cur.l) {
          cur.l = node;
          break;
        }
        cur = cur.l;
      } else {
        if (!cur.r) {
          cur.r = node;
          break;
        }
        cur = cur.r;
      }
    }
  }
  const out: number[] = [];
  const rec = (n: N | null) => {
    if (!n) return;
    if (order === 'preorder') out.push(n.v);
    rec(n.l);
    if (order === 'inorder') out.push(n.v);
    rec(n.r);
    if (order === 'postorder') out.push(n.v);
  };
  if (order === 'levelorder') {
    const q: N[] = root ? [root] : [];
    while (q.length) {
      const n = q.shift();
      if (!n) break;
      out.push(n.v);
      if (n.l) q.push(n.l);
      if (n.r) q.push(n.r);
    }
  } else rec(root);
  return out;
}

describe('BST insert', () => {
  it('builds a valid BST whose in-order is the sorted input, for seeded and arbitrary inputs', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const input = bstInsert.generateInput(seed);
      const trace = bstInsert.run(input);
      expect(inorder(last(trace))).toEqual(sorted(input.values));
      expectBstInvariant(trace);
    }
    fc.assert(
      fc.property(distinct, (values) => {
        const trace = bstInsert.run({ values });
        expect(inorder(last(trace))).toEqual(sorted(values));
        expect(reachable(last(trace))).toHaveLength(values.length);
        expectBstInvariant(trace);
      }),
      { numRuns: 200 },
    );
  });
  it('matches the structure of the silent builder and references executable lines', () => {
    const input = bstInsert.generateInput(3);
    const trace = bstInsert.run(input);
    expect(reference(input.values, 'preorder')).toEqual(
      reachable(last(trace)).map((id) => Number(last(trace).nodes[id]?.value)),
    );
    expectValidLineReferences(bstInsert, trace);
    expect(bstInsert.run(input)).toEqual(trace);
  });
});

describe('BST search', () => {
  const found = (values: number[], value: number): NodeValue | null => {
    const s = last(bstSearch.run({ values, value }));
    const hit = s.highlights.find((h) => h.style === 'found');
    return hit ? (s.nodes[hit.ids[0] ?? '']?.value ?? null) : null;
  };
  it('finds present targets and reports absent ones', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const input = bstSearch.generateInput(seed);
      expect(found(input.values, input.value)).toBe(
        input.values.includes(input.value) ? input.value : null,
      );
      expectBstInvariant(bstSearch.run(input));
    }
    fc.assert(
      fc.property(distinct, fc.integer({ min: 1, max: 99 }), (values, value) => {
        expect(found(values, value)).toBe(values.includes(value) ? value : null);
      }),
      { numRuns: 200 },
    );
  });
  it('marks the whole tree as error on a miss and references executable lines', () => {
    const miss = bstSearch.run({ values: [5, 2, 8], value: 7 });
    expect(last(miss).highlights.find((h) => h.style === 'error')?.ids).toHaveLength(3);
    expectValidLineReferences(bstSearch, miss);
    expectValidLineReferences(bstSearch, bstSearch.run({ values: [5, 2, 8], value: 2 }));
  });
});

describe('BST delete', () => {
  it('removes the value while keeping a valid BST, across leaf, one-child, two-child, root, and absent cases', () => {
    const cases: [number[], number][] = [
      [[5, 3, 8], 3],
      [[5, 3, 8, 2], 3],
      [[5, 3, 8, 2, 4], 3],
      [[5, 3, 8, 6, 9, 7], 5],
      [[5], 5],
      [[5, 3, 8], 7],
      [[5, 3, 8, 7, 9], 8],
    ];
    for (const [values, value] of cases) {
      const trace = bstDelete.run({ values, value });
      expect(inorder(last(trace))).toEqual(sorted(values.filter((v) => v !== value)));
      expect(reachable(last(trace))).toHaveLength(Object.keys(last(trace).nodes).length);
      expectBstInvariant(trace);
      expectValidLineReferences(bstDelete, trace);
    }
  });
  it('holds for seeded and arbitrary inputs', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const input = bstDelete.generateInput(seed);
      const trace = bstDelete.run(input);
      expect(inorder(last(trace))).toEqual(sorted(input.values.filter((v) => v !== input.value)));
      expectBstInvariant(trace);
    }
    fc.assert(
      fc.property(distinct, fc.integer({ min: 1, max: 99 }), (values, value) => {
        const trace = bstDelete.run({ values, value });
        expect(inorder(last(trace))).toEqual(sorted(values.filter((v) => v !== value)));
        expectBstInvariant(trace);
      }),
      { numRuns: 200 },
    );
  });
});

describe('Tree traversals', () => {
  const orders: TraversalOrder[] = ['inorder', 'preorder', 'postorder', 'levelorder'];
  const output = (values: number[], order: TraversalOrder) =>
    last(bstTraversal.run({ values, order })).auxiliary.order?.state;
  it('produces the reference order for every traversal, seeded and arbitrary', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = bstTraversal.generateInput(seed);
      expect(output(input.values, input.order)).toEqual(reference(input.values, input.order));
    }
    fc.assert(
      fc.property(distinct, fc.constantFrom(...orders), (values, order) => {
        expect(output(values, order)).toEqual(reference(values, order));
      }),
      { numRuns: 200 },
    );
  });
  it('visits nodes in output order and references executable lines for each order', () => {
    for (const order of orders) {
      const trace = bstTraversal.run({ values: [8, 3, 10, 1, 6, 14], order });
      const s = last(trace);
      expect(s.visited.map((id) => Number(s.nodes[id]?.value))).toEqual(
        reference([8, 3, 10, 1, 6, 14], order),
      );
      expectValidLineReferences(bstTraversal, trace);
    }
    expect(output([], 'levelorder')).toEqual([]);
  });
});

describe('registry', () => {
  it('lists the tree category', () => {
    expect(registry.byCategory().map((g) => g.category)).toContain('tree');
  });
});
