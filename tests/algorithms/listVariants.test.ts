import { describe, expect, it } from 'vitest';
import { listCircular } from '@/algorithms/linkedList/circular';
import { listDoubly } from '@/algorithms/linkedList/doubly';
import { generateListIndexInput } from '@/algorithms/linkedList/input';
import type { AlgorithmMeta } from '@/engine/registry';
import type { LinkedSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'linked'>): LinkedSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'linked'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** The values reachable from head, stopping when a node repeats so a circular list terminates. */
const fromHead = (snapshot: LinkedSnapshot): number[] => {
  const out: number[] = [];
  const seen = new Set<string>();
  let id = snapshot.pointers.head ?? null;
  while (id !== null && !seen.has(id) && snapshot.nodes[id]) {
    seen.add(id);
    out.push(Number(snapshot.nodes[id]?.value ?? 0));
    id = snapshot.next[id] ?? null;
  }
  return out;
};

describe('Doubly linked list', () => {
  it('removes exactly the node at the given index, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateListIndexInput(seed);
      const expected = input.values.filter((_, i) => i !== input.index);
      expect(fromHead(last(listDoubly.run(input))), `seed ${seed}`).toEqual(expected);
    }
  });

  it('marks the list as doubly linked, which is what makes the return arrows render', () => {
    const trace = listDoubly.run(generateListIndexInput(1));
    expect(trace.initial.doubly).toBe(true);
    expect(last(trace).doubly).toBe(true);
  });

  /**
   * The saving is the whole point of the page, so the number it claims has to be the number of
   * nodes a singly linked list would actually have walked: everything before the target.
   */
  it('reports the walk a singly linked list would have needed', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateListIndexInput(seed);
      const state = panel(listDoubly.run(input), 'cost');
      expect(state['singly would walk'], `seed ${seed}`).toBe(
        input.index === 1 ? '1 node' : `${input.index} nodes`,
      );
      expect(state['backwards walk'], `seed ${seed}`).toBe(`${input.values.length} steps`);
    }
  });

  it('visits every node walking backwards, in reverse order', () => {
    const input = { values: [4, 8, 15, 16], index: 2 };
    const trace = listDoubly.run(input);
    const order = trace.snapshots
      .map((s) => s.visited.at(-1))
      .filter((id, i, a): id is string => id !== undefined && id !== a[i - 1]);
    const values = order.map((id) => Number(trace.initial.nodes[id]?.value ?? 0));
    expect(values).toEqual([16, 15, 8, 4]);
  });

  it('handles the head and the tail, where one neighbour is missing', () => {
    expect(fromHead(last(listDoubly.run({ values: [1, 2, 3], index: 0 })))).toEqual([2, 3]);
    expect(fromHead(last(listDoubly.run({ values: [1, 2, 3], index: 2 })))).toEqual([1, 2]);
    expect(fromHead(last(listDoubly.run({ values: [7], index: 0 })))).toEqual([]);
  });
});

describe('Circular linked list', () => {
  it('has no null anywhere: every node points at another', () => {
    const trace = listCircular.run(generateListIndexInput(1));
    for (const snapshot of [trace.initial, last(trace)]) {
      expect(snapshot.circular).toBe(true);
      for (const id of Object.keys(snapshot.nodes)) expect(snapshot.next[id]).not.toBeNull();
    }
  });

  /** Rotating is a change of viewpoint, so the links must come out exactly as they went in. */
  it('rotates without relinking anything', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const trace = listCircular.run(generateListIndexInput(seed));
      expect(last(trace).next, `seed ${seed}`).toEqual(trace.initial.next);
      expect(panel(trace, 'round').relinked, `seed ${seed}`).toBe('0 pointers');
    }
  });

  it('reads as the input rotated left by the given amount', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateListIndexInput(seed);
      const by = input.index;
      const expected = [...input.values.slice(by), ...input.values.slice(0, by)];
      expect(fromHead(last(listCircular.run(input))), `seed ${seed}`).toEqual(expected);
    }
  });

  it('goes round exactly once, visiting every node', () => {
    const input = { values: [3, 1, 4, 1, 5], index: 2 };
    const trace = listCircular.run(input);
    expect(panel(trace, 'round').visited).toBe(`${input.values.length} nodes`);
    expect(new Set(last(trace).visited).size).toBe(input.values.length);
  });

  it('rotating by the whole length would come back to the start', () => {
    const values = [1, 2, 3, 4];
    expect(fromHead(last(listCircular.run({ values, index: 3 })))).toEqual([4, 1, 2, 3]);
    expect(fromHead(last(listCircular.run({ values, index: 1 })))).toEqual([2, 3, 4, 1]);
  });
});

describe('both pages', () => {
  it.each([
    ['Doubly', listDoubly],
    ['Circular', listCircular],
  ])('%s is deterministic', (_name, meta: AlgorithmMeta) => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
  });
});

describe('the rotated frame', () => {
  /**
   * head and tail name the two ends of the drawn row, so after a rotation they must both have
   * moved. A tail left behind labels a node in the middle of the picture.
   */
  it('leaves tail directly before head, never stranded mid-list', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const snapshot = last(listCircular.run(generateListIndexInput(seed)));
      const head = snapshot.pointers.head;
      const tail = snapshot.pointers.tail;
      expect(tail, `seed ${seed}`).toBeDefined();
      expect(snapshot.next[tail ?? ''], `seed ${seed}`).toBe(head);
    }
  });
});
