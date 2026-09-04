import { describe, expect, it } from 'vitest';
import { generateListInput } from '@/algorithms/linkedList/input';
import { listXor } from '@/algorithms/linkedList/xorList';
import type { LinkedSnapshot, Trace } from '@/engine/trace';

const last = (trace: Trace<'linked'>): LinkedSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const panel = (snapshot: LinkedSnapshot, name: string): Record<string, unknown> => {
  const state = snapshot.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

const BASE = 0x100;
const GAPS = [0x18, 0x28, 0x10, 0x30, 0x20, 0x38, 0x48, 0x14, 0x24, 0x34, 0x1c, 0x2c];
const address = (i: number): number => GAPS.slice(0, i).reduce((sum, gap) => sum + gap, BASE);
const indexOfAddress = (a: number): number =>
  Array.from({ length: GAPS.length + 1 }, (_, i) => i).findIndex((i) => address(i) === a);

/** The stored words, worked out independently of the page. */
const storedWords = (n: number): number[] =>
  Array.from(
    { length: n },
    (_, i) => (i === 0 ? 0 : address(i - 1)) ^ (i === n - 1 ? 0 : address(i + 1)),
  );

describe('XOR linked list', () => {
  it('opens with no links at all, which is the whole point', () => {
    const trace = listXor.run(generateListInput(1, 6));
    for (const id of Object.keys(trace.initial.nodes)) {
      expect(trace.initial.next[id], id).toBeNull();
    }
    expect(trace.initial.layout).toHaveLength(Object.keys(trace.initial.nodes).length);
  });

  /**
   * The page claims each link is derived rather than stored, so the arithmetic it shows has to
   * be the arithmetic that actually recovers the neighbour. This walks the list using only the
   * stored words and checks it reaches every node in order.
   */
  it('the stored words really do recover the list, walked independently', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = generateListInput(seed, 6);
      const stored = storedWords(input.values.length);
      const visitedOrder: number[] = [];
      let prev = 0;
      let cur = address(0);
      while (cur !== 0) {
        const index = indexOfAddress(cur);
        visitedOrder.push(index);
        const next = (stored[index] ?? 0) ^ prev;
        prev = cur;
        cur = next;
      }
      expect(visitedOrder, `seed ${seed}`).toEqual(input.values.map((_, i) => i));
    }
  });

  it('walks backwards from the tail with the identical arithmetic', () => {
    const n = 6;
    const stored = storedWords(n);
    const order: number[] = [];
    let prev = 0;
    let cur = address(n - 1);
    while (cur !== 0) {
      const index = indexOfAddress(cur);
      order.push(index);
      const next = (stored[index] ?? 0) ^ prev;
      prev = cur;
      cur = next;
    }
    expect(order).toEqual([5, 4, 3, 2, 1, 0]);
  });

  it('ends with every link drawn, in the order the values were given', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const input = generateListInput(seed, 6);
      const snapshot = last(listXor.run(input));
      const ids = input.values.map((_, i) => `n${String(i)}`);
      ids.forEach((id, i) => {
        expect(snapshot.next[id], `seed ${seed} node ${i}`).toBe(ids[i + 1] ?? null);
      });
    }
  });

  it('visits every node exactly once', () => {
    const input = generateListInput(3, 6);
    const snapshot = last(listXor.run(input));
    expect(new Set(snapshot.visited).size).toBe(input.values.length);
  });

  /** The head's stored word is the second node's address alone, since nothing precedes it. */
  it('treats the ends as XOR with zero rather than as special cases', () => {
    const stored = storedWords(4);
    expect(stored[0]).toBe(address(1));
    expect(stored[3]).toBe(address(2));
    expect(stored[1]).toBe(address(0) ^ address(2));
  });

  it('reports one word per node, against the two a doubly linked list needs', () => {
    const state = panel(last(listXor.run(generateListInput(2, 6))), 'step');
    expect(state['words per node']).toBe(1);
    expect(state['random access']).toBe('impossible');
  });

  it('is deterministic', () => {
    const input = listXor.generateInput(4);
    expect(listXor.run(input)).toEqual(listXor.run(input));
  });
});

/**
 * These read the `memory` panel the page actually renders, rather than the helper above — an
 * earlier version of this block compared the test's own copy of the addresses with itself and
 * would have passed whatever the page did.
 */
describe('the made-up addresses', () => {
  const memory = (values: number[]): [string, string][] =>
    Object.entries(panel(last(listXor.run({ values })), 'memory')).map(([k, v]) => [k, String(v)]);

  it('shows the stored words an independent calculation gives', () => {
    const values = [5, 6, 7, 8, 9, 10];
    const expected = storedWords(values.length).map(
      (w) => `0x${w.toString(16).toUpperCase().padStart(3, '0')}`,
    );
    expect(memory(values).map(([, word]) => word)).toEqual(expected);
  });

  /**
   * A constant stride makes different pairs XOR to the same word — with 16 bytes between every
   * node, half the words come out identical, which reads as though the field carried less than
   * it does. The addresses are spaced unevenly for that reason, so this asserts the spacing.
   */
  it('give a distinct stored word to every interior node', () => {
    const words = memory([5, 6, 7, 8, 9, 10])
      .map(([, word]) => word)
      .slice(1, -1);
    expect(new Set(words).size).toBe(words.length);
  });
});
