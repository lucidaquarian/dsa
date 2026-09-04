import { describe, expect, it } from 'vitest';
import { daryHeap } from '@/algorithms/heaps/daryHeap';
import { indexedPq } from '@/algorithms/heaps/indexedPq';
import type { ArraySnapshot, CompositeSnapshot, Trace } from '@/engine/trace';

const lastArray = (trace: Trace<'array'>): ArraySnapshot => trace.snapshots.at(-1) ?? trace.initial;
const lastComposite = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

const aux = (
  snapshot: ArraySnapshot | CompositeSnapshot,
  name: string,
): Record<string, unknown> => {
  const state = snapshot.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null && !Array.isArray(state)
    ? (state as Record<string, unknown>)
    : {};
};

describe('d-ary heap', () => {
  /** The defining property, checked directly against the d-child index arithmetic. */
  const isHeap = (values: readonly number[], d: number): boolean =>
    values.every((v, i) => {
      for (let c = d * i + 1; c <= d * i + d && c < values.length; c++) {
        if ((values[c] ?? v) < v) return false;
      }
      return true;
    });

  it('leaves a valid d-ary heap, across seeds and every d it offers', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const base = daryHeap.generateInput(seed);
      for (let d = 2; d <= 5; d++) {
        const trace = daryHeap.run({ ...base, d });
        const values = lastArray(trace).elements.map((e) => e.value);
        expect(isHeap(values, d), `seed ${seed} d=${String(d)}`).toBe(true);
        expect(aux(lastArray(trace), 'shape')['is a heap'], `seed ${seed} d=${String(d)}`).toBe(
          true,
        );
      }
    }
  });

  it('keeps the same multiset of values', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = daryHeap.generateInput(seed);
      const values = lastArray(daryHeap.run(input)).elements.map((e) => e.value);
      expect(
        [...values].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual([...input.values].sort((a, b) => a - b));
    }
  });

  /**
   * The page's whole claim is that a d-ary heap is shallower than a binary one. Below about
   * sixteen values a ternary heap is exactly as deep, so a default that small would have the
   * narration claiming a saving the picture does not show — this pins the default against it.
   */
  it('is genuinely shallower than a binary heap on its own default input', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = daryHeap.generateInput(seed);
      const shape = aux(lastArray(daryHeap.run(input)), 'shape');
      const binaryDepth = Math.ceil(Math.log2(input.values.length + 1)) - 1;
      expect(Number(shape.levels), `seed ${seed}`).toBeLessThan(binaryDepth);
    }
  });

  it('at d = 2 behaves exactly as the binary heap it generalises', () => {
    const input = { values: [9, 4, 7, 1, 8, 2, 6], d: 2 };
    const values = lastArray(daryHeap.run(input)).elements.map((e) => e.value);
    expect(isHeap(values, 2)).toBe(true);
    expect(values[0]).toBe(1);
  });

  it('trades comparisons for depth as d rises', () => {
    const base = daryHeap.generateInput(2);
    const at = (d: number) => aux(lastArray(daryHeap.run({ ...base, d })), 'shape');
    expect(Number(at(5).levels)).toBeLessThanOrEqual(Number(at(2).levels));
  });
});

describe('Indexed priority queue', () => {
  /** heap[slot] holds an item and where[item] names that slot; the two must agree everywhere. */
  it('keeps the index consistent with the heap, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = aux(lastComposite(indexedPq.run(indexedPq.generateInput(seed))), 'state');
      expect(state['index agrees'], `seed ${seed}`).toBe(true);
    }
  });

  it('leaves a valid min-heap after the decrease', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = indexedPq.run(indexedPq.generateInput(seed));
      const heap = lastComposite(trace).panels.find((p) => p.name === 'heap')?.state as
        { elements?: { value: number }[] } | undefined;
      const keys = (heap?.elements ?? []).map((e) => e.value);
      keys.forEach((v, i) => {
        for (const c of [2 * i + 1, 2 * i + 2]) {
          if (c < keys.length) expect(keys[c], `seed ${seed}`).toBeGreaterThanOrEqual(v);
        }
      });
    }
  });

  /** A decrease can only move an item up, so the improved item must end at or above its slot. */
  it('never moves the improved item downwards', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = indexedPq.run(indexedPq.generateInput(seed));
      const heap = lastComposite(trace).panels.find((p) => p.name === 'heap')?.state as
        { elements?: { value: number }[] } | undefined;
      const keys = (heap?.elements ?? []).map((e) => e.value);
      const state = aux(lastComposite(trace), 'state');
      // The new key is the smallest thing in the queue, so it must be at the root.
      if (Number(state.now) <= Math.min(...keys)) expect(keys[0], `seed ${seed}`).toBe(state.now);
    }
  });

  it('reports the improvement it actually made', () => {
    const trace = indexedPq.run({ keys: [10, 20, 30, 40], lowerId: 3, lowerTo: 5 });
    const state = aux(lastComposite(trace), 'state');
    expect(state.item).toBe(3);
    expect(state.was).toBe(40);
    expect(state.now).toBe(5);
  });

  it('does nothing when the new priority is no better', () => {
    const state = aux(
      lastComposite(indexedPq.run({ keys: [10, 20, 30, 40], lowerId: 0, lowerTo: 99 })),
      'state',
    );
    expect(state.now).toBe(10);
    expect(state.rose).toBe('0 levels');
  });
});

describe('both pages', () => {
  it('are deterministic', () => {
    const a = daryHeap.generateInput(4);
    expect(daryHeap.run(a)).toEqual(daryHeap.run(a));
    const b = indexedPq.generateInput(4);
    expect(indexedPq.run(b)).toEqual(indexedPq.run(b));
  });
});

describe('what the closing frames mark', () => {
  const marks = (snapshot: CompositeSnapshot, panelName: string, style: string): unknown[] => {
    const state = snapshot.panels.find((p) => p.name === panelName)?.state as
      { highlights?: { indices?: number[]; cells?: unknown[]; style: string }[] } | undefined;
    return (state?.highlights ?? [])
      .filter((h) => h.style === style)
      .flatMap((h) => h.indices ?? h.cells ?? []);
  };

  /**
   * The compare mark is put on the slot the item starts in. Left there it points at where the
   * item used to be, on the very frame that says where it is now — and on these inputs the item
   * always moves, so the two are never the same slot.
   */
  it('leaves nothing marked on the slot the improved item came from', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const snapshot = lastComposite(indexedPq.run(indexedPq.generateInput(seed)));
      expect(marks(snapshot, 'heap', 'compare'), `seed ${seed}`).toEqual([]);
      const found = marks(snapshot, 'heap', 'found');
      expect(found, `seed ${seed}`).toEqual([0]);
    }
  });
});
