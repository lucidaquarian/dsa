import { describe, expect, it } from 'vitest';
import { floydCycle } from '@/algorithms/linkedList/floydCycle';
import {
  generateCycleInput,
  generateNthInput,
  generateTwoListInput,
} from '@/algorithms/linkedList/input';
import { listMergeSort } from '@/algorithms/linkedList/mergeSortList';
import { listMergeTwo } from '@/algorithms/linkedList/mergeTwo';
import { listMiddle } from '@/algorithms/linkedList/middle';
import { listPalindrome } from '@/algorithms/linkedList/palindrome';
import { listNthFromEnd } from '@/algorithms/linkedList/nthFromEnd';
import type { AlgorithmMeta } from '@/engine/registry';
import type { LinkedSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'linked'>): LinkedSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (trace: Trace<'linked'>, name: string): Record<string, unknown> => {
  const state = last(trace).auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('Middle of a list', () => {
  /** Counting the nodes and walking half of them, which is the two-pass version. */
  const refMiddle = (values: number[]): number => Math.floor(values.length / 2);

  it('lands on the same node as counting first, across lengths', () => {
    for (let size = 1; size <= 12; size++) {
      const values = Array.from({ length: size }, (_, i) => (i + 1) * 3);
      const state = panel(listMiddle.run({ values }), 'walk');
      expect(state['middle index'], `${String(size)} nodes`).toBe(refMiddle(values));
      expect(state.middle, `${String(size)} nodes`).toBe(values[refMiddle(values)]);
    }
  });

  /**
   * The saving is the second pass, so the walk must take about half the nodes' worth of
   * moves — a version that counted first and then walked would land on the same node.
   */
  it('moves the slow pointer about half as many times as there are nodes', () => {
    for (let size = 2; size <= 12; size++) {
      const values = Array.from({ length: size }, (_, i) => i + 1);
      const steps = Number(panel(listMiddle.run({ values }), 'walk').steps);
      expect(steps, `${String(size)} nodes`).toBe(Math.floor(size / 2));
    }
  });

  it('handles one node and an empty list', () => {
    expect(panel(listMiddle.run({ values: [7] }), 'walk')['middle index']).toBe(0);
    expect(panel(listMiddle.run({ values: [] }), 'walk').middle).toBe('—');
  });
});

describe('Nth node from the end', () => {
  it('finds the same node as counting from the front, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateNthInput(seed);
      const state = panel(listNthFromEnd.run(input), 'gap');
      const expected = input.values.length - input.n;
      if (expected < 0) {
        expect(state.found, `seed ${seed}`).toBe(false);
      } else {
        expect(state['index from the front'], `seed ${seed}`).toBe(expected);
      }
    }
  });

  it('finds the last node for n = 1 and the first for n = length', () => {
    const values = [4, 9, 2, 7, 5];
    expect(panel(listNthFromEnd.run({ values, n: 1 }), 'gap')['index from the front']).toBe(4);
    expect(panel(listNthFromEnd.run({ values, n: 5 }), 'gap')['index from the front']).toBe(0);
  });

  /** Asking for more nodes than exist must be refused, not answered with the head. */
  it('refuses an n longer than the list', () => {
    const values = [4, 9, 2];
    expect(panel(listNthFromEnd.run({ values, n: 4 }), 'gap').found).toBe(false);
    expect(panel(listNthFromEnd.run({ values, n: 3 }), 'gap').found).toBe(true);
  });
});

describe("Floyd's cycle detection", () => {
  it('finds a cycle exactly when the tail was linked back, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateCycleInput(seed);
      const state = panel(floydCycle.run(input), 'search');
      expect(state.cycle, `seed ${seed}`).toBe(input.entersAt >= 0);
    }
  });

  it('reports the index the loop actually starts at, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateCycleInput(seed);
      if (input.entersAt < 0) continue;
      expect(panel(floydCycle.run(input), 'search')['loop starts at index'], `seed ${seed}`).toBe(
        input.entersAt,
      );
    }
  });

  /**
   * The two ends of the range: a loop back to the head, and a loop that is just the last
   * node pointing at itself. Both are easy to get wrong by one and neither shows up in a
   * middling case.
   */
  it('handles a loop back to the head and a single-node loop', () => {
    const values = [1, 2, 3, 4, 5];
    const toHead = panel(floydCycle.run({ values, entersAt: 0 }), 'search');
    expect(toHead.cycle).toBe(true);
    expect(toHead['loop starts at index']).toBe(0);

    const selfLoop = panel(floydCycle.run({ values, entersAt: 4 }), 'search');
    expect(selfLoop.cycle).toBe(true);
    expect(selfLoop['loop starts at index']).toBe(4);
  });

  it('says no cycle when the list simply ends', () => {
    expect(panel(floydCycle.run({ values: [1, 2, 3], entersAt: -1 }), 'search').cycle).toBe(false);
  });

  /**
   * The pointers must actually meet inside the loop rather than the page walking the list
   * some other way — the meeting step count cannot exceed the number of nodes.
   */
  it('meets within a number of steps bounded by the list length', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = generateCycleInput(seed);
      if (input.entersAt < 0) continue;
      const state = panel(floydCycle.run(input), 'search');
      expect(Number(state['meeting steps']), `seed ${seed}`).toBeLessThanOrEqual(
        input.values.length,
      );
      expect(Number(state['walk to the entrance']), `seed ${seed}`).toBeLessThanOrEqual(
        input.values.length,
      );
    }
  });
});

describe('Merge two sorted lists', () => {
  const merged = (trace: Trace<'linked'>): number[] => {
    const snapshot = last(trace);
    const order: number[] = [];
    const seen = new Set<string>();
    let id = snapshot.pointers.head ?? null;
    while (id !== null && !seen.has(id) && snapshot.nodes[id]) {
      seen.add(id);
      order.push(Number(snapshot.nodes[id]?.value ?? 0));
      id = snapshot.next[id] ?? null;
    }
    return order;
  };

  it('produces the two lists interleaved in order, across seeds', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = generateTwoListInput(seed);
      const expected = [...input.a, ...input.b].sort((x, y) => x - y);
      expect(merged(listMergeTwo.run(input)), `seed ${seed}`).toEqual(expected);
    }
  });

  it('handles one list being empty, and both', () => {
    expect(merged(listMergeTwo.run({ a: [], b: [2, 5] }))).toEqual([2, 5]);
    expect(merged(listMergeTwo.run({ a: [1, 4], b: [] }))).toEqual([1, 4]);
    expect(merged(listMergeTwo.run({ a: [], b: [] }))).toEqual([]);
  });

  /**
   * Merging is worth having because it costs one comparison per node placed while both lists
   * are running, and none for the tail. A version that compared everything would produce the
   * same list.
   */
  it('never compares more than the shorter list plus the longer one', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = generateTwoListInput(seed);
      const state = panel(listMergeTwo.run(input), 'merge');
      expect(Number(state.comparisons), `seed ${seed}`).toBeLessThan(
        input.a.length + input.b.length,
      );
    }
  });

  it('takes from the first list when the fronts are equal, which is what keeps it stable', () => {
    // both lists start with 5; a stable merge places the first list's node first
    const trace = listMergeTwo.run({ a: [5, 9], b: [5, 7] });
    expect(merged(trace)).toEqual([5, 5, 7, 9]);
    const ids = last(trace);
    const first = ids.pointers.head ?? '';
    // the first list's nodes were created first, so its id sorts before the second list's
    expect(first).toBe('n0');
  });
});

describe('Merge sort on a list', () => {
  const sortedOut = (trace: Trace<'linked'>): number[] => {
    const snapshot = last(trace);
    const order: number[] = [];
    const seen = new Set<string>();
    let id = snapshot.pointers.head ?? null;
    while (id !== null && !seen.has(id) && snapshot.nodes[id]) {
      seen.add(id);
      order.push(Number(snapshot.nodes[id]?.value ?? 0));
      id = snapshot.next[id] ?? null;
    }
    return order;
  };

  it('sorts the list, across seeds', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const input = listMergeSort.generateInput(seed);
      expect(sortedOut(listMergeSort.run(input)), `seed ${seed}`).toEqual(
        [...input.values].sort((x, y) => x - y),
      );
    }
  });

  it('sorts lists of every length up to twelve', () => {
    for (let size = 0; size <= 12; size++) {
      const values = Array.from({ length: size }, (_, i) => ((i * 7) % 13) + 1);
      expect(sortedOut(listMergeSort.run({ values })), `${String(size)} nodes`).toEqual(
        [...values].sort((x, y) => x - y),
      );
    }
  });

  /**
   * Doubling the run length each pass means log n passes, not n. A version that merged one
   * node at a time into a growing sorted list would sort correctly and take n passes.
   */
  it('takes a number of passes that grows with the log of the length', () => {
    for (const size of [4, 8, 16]) {
      const values = Array.from({ length: size }, (_, i) => size - i);
      const passes = Number(panel(listMergeSort.run({ values }), 'passes').passes);
      expect(passes, `${String(size)} nodes`).toBeLessThanOrEqual(Math.ceil(Math.log2(size)) + 1);
    }
  });
});

describe.each([
  ['Middle', listMiddle],
  ['Nth from the end', listNthFromEnd],
  ["Floyd's cycle detection", floydCycle],
  ['Merge two', listMergeTwo],
  ['Merge sort', listMergeSort],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic', () => {
    const input = meta.generateInput(4);
    expect(meta.run(input)).toEqual(meta.run(input));
  });

  it('keeps no working highlight past the step that owns it', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const left = (last(meta.run(meta.generateInput(seed)) as Trace<'linked'>).highlights ?? [])
        .filter((h) => h.ids.length > 0)
        .map((h) => h.style);
      expect(left, `seed ${seed}`).not.toContain('compare');
    }
  });
});

/**
 * The two guards that answer a list too short to work on.
 *
 * `listSchema`'s size starts at 0, so "a list this short" is two cases, and both pages described
 * one of them: merge sort told an emptied Values box that "a list of one node is already sorted",
 * and the palindrome page printed the count with the noun missing — "A list of 0 reads the same
 * either way". What is pinned here is that each page names the list it was actually given, and
 * that the figures beside the sentence agree with it.
 */
describe('a list too short to sort', () => {
  const only = (meta: AlgorithmMeta, values: number[]): string => {
    const said = meta
      .run({ values })
      .events.flatMap((e) => ('message' in e && typeof e.message === 'string' ? [e.message] : []));
    expect(said, `${meta.id} on ${String(values.length)} nodes answers in one frame`).toHaveLength(
      1,
    );
    return said[0] ?? '';
  };

  it('tells an empty list it is empty, and a single node it is single', () => {
    expect(only(listMergeSort, [])).toMatch(/^An empty list is already sorted/);
    expect(only(listMergeSort, [7])).toBe('A list of one node is already sorted.');
    expect(only(listPalindrome, [])).toBe('An empty list reads the same either way.');
    expect(only(listPalindrome, [7])).toBe('A list of one node reads the same either way.');
    // Neither sentence may name a node count the list has not got.
    expect(only(listMergeSort, [])).not.toMatch(/one node|1 node/);
    expect(only(listPalindrome, [])).not.toMatch(/\b0\b|one node/);
  });

  it('reports no work done, on either page and either size', () => {
    for (const values of [[], [7]]) {
      const passes = last(listMergeSort.run({ values })).auxiliary?.passes;
      expect(passes, `merge sort on ${String(values.length)} nodes`).toMatchObject({
        state: { passes: 0, merges: 0 },
      });
    }
  });

  it('still answers the question on an empty list', () => {
    // The sentences above are only honest if the verdict behind them is right: an empty list is
    // a palindrome, and the page has to say so rather than decline.
    expect(last(listPalindrome.run({ values: [] })).auxiliary?.check).toMatchObject({
      state: { palindrome: true },
    });
  });
});
