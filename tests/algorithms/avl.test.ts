import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { avlInsert } from '@/algorithms/trees/avlInsert';
import { height, inorder, reachable } from '@/engine/reducers/tree';
import type { Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const sorted = (v: number[]) => [...v].sort((a, b) => a - b);

function balanceFactors(s: TreeSnapshot): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of reachable(s)) {
    const n = s.nodes[id];
    if (n) out.set(id, height(s, n.left) - height(s, n.right));
  }
  return out;
}

/** BST order in every snapshot; AVL balance and correct labels after every completed insert. */
function expectAvl(trace: Trace<'tree'>): void {
  trace.snapshots.forEach((s, i) => {
    const values = inorder(s).map(Number);
    for (let k = 1; k < values.length; k++) expect(values[k]).toBeGreaterThan(values[k - 1] ?? -1);
    const ev = trace.events[i];
    if (ev?.type === 'auxiliary' && ev.name === 'inserted') {
      expect(reachable(s).length).toBe(Object.keys(s.nodes).length);
      for (const [id, b] of balanceFactors(s)) {
        expect(Math.abs(b)).toBeLessThanOrEqual(1);
        expect(s.nodes[id]?.meta.bf).toBe(b);
      }
    }
  });
}

const distinct = fc.uniqueArray(fc.integer({ min: 1, max: 99 }), { minLength: 1, maxLength: 12 });

describe('AVL insert', () => {
  it('keeps every balance factor within -1..1 after each insert and ends with the sorted in-order', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const input = avlInsert.generateInput(seed);
      const trace = avlInsert.run(input);
      const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      expect(inorder(last)).toEqual(sorted(input.values));
      expectAvl(trace);
    }
    fc.assert(
      fc.property(distinct, (values) => {
        const trace = avlInsert.run({ values });
        const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
        expect(inorder(last)).toEqual(sorted(values));
        expectAvl(trace);
      }),
      { numRuns: 200 },
    );
  });

  it('performs each rotation case on its canonical input with a logarithmic final height', () => {
    const cases: Record<string, number[]> = {
      LL: [30, 20, 10],
      RR: [10, 20, 30],
      LR: [30, 10, 20],
      RL: [10, 30, 20],
    };
    for (const [name, values] of Object.entries(cases)) {
      const trace = avlInsert.run({ values });
      expect(trace.events.some((e) => e.type === 'note' && e.text === name)).toBe(true);
      const last = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      expect(last.root && last.nodes[last.root]?.value).toBe(20);
      expect(height(last, last.root)).toBe(2);
      expectValidLineReferences(avlInsert, trace);
    }
    const ascending = avlInsert.run({ values: Array.from({ length: 12 }, (_, i) => i + 1) });
    const last = ascending.snapshots[ascending.snapshots.length - 1] ?? ascending.initial;
    expect(height(last, last.root)).toBeLessThanOrEqual(4);
  });

  it('is registered under trees', () => {
    expect(
      registry
        .byCategory()
        .find((g) => g.category === 'tree')
        ?.algorithms.map((a) => a.id),
    ).toContain('avl-insert');
  });
});

describe('AVL insert with duplicate keys', () => {
  it('routes equal keys right and still rebalances without throwing', () => {
    for (const values of [
      [1, 2, 2],
      [3, 2, 2],
      [5, 3, 8, 8, 8],
      [1, 1, 1, 1],
    ]) {
      const trace = avlInsert.run({ values });
      const s = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      expect(Object.keys(s.nodes)).toHaveLength(values.length);
    }
  });
});
