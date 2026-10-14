import { describe, expect, it } from 'vitest';
import { caseAnalysis } from '@/algorithms/complexity/caseAnalysis';
import { daryHeap } from '@/algorithms/heaps/daryHeap';
import { listDoubly } from '@/algorithms/linkedList/doubly';
import { stabilityDemo } from '@/algorithms/sorting/stabilityDemo';
import { chainFrom } from '@/engine/reducers/linked';

/**
 * Four sentences that claimed more than the run behind them.
 *
 * None of these pages computes a wrong answer: the counts, the layouts and the depths are all
 * right, and were checked against references by the tests that already cover them. What was
 * wrong is the sentence printed beside them — a label the page said it had moved and had not, a
 * count said to lie between two numbers it was equal to, a list of indices promised and left
 * empty, and a saving claimed over the very structure the page had just built.
 */

const messages = (trace: { events: readonly { message?: string }[] }): string[] =>
  trace.events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

const panel = (
  trace: { snapshots: readonly { auxiliary: Record<string, { state: unknown } | undefined> }[] },
  name: string,
): Record<string, unknown> => {
  const state = trace.snapshots[trace.snapshots.length - 1]?.auxiliary[name]?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

describe('Doubly linked list: the tail it says it moved', () => {
  /**
   * The page narrates "it has no successor, so it was the tail and the tail steps back" against
   * line 6 of its own listing, `else list.tail = node.prev`, and never executed it: `deleteNode`
   * took the label off with the node and nothing put it back, so the surviving list had no tail
   * at all.
   */
  it('moves the tail back when the last node is removed', () => {
    const trace = listDoubly.run({ values: [1, 2, 3], index: 2 });
    const final = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
    const chain = chainFrom(final, final.pointers.head);
    expect(chain.map((id) => Number(final.nodes[id]?.value))).toEqual([1, 2]);
    expect(final.pointers.tail).toBe(chain[chain.length - 1]);
    expect(messages(trace).join(' ')).toMatch(/it was the tail and the tail steps back/);
  });

  it('keeps the label on the last node whichever node is removed', () => {
    for (const index of [0, 1, 2, 3]) {
      const trace = listDoubly.run({ values: [1, 2, 3, 4], index });
      const final = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
      const chain = chainFrom(final, final.pointers.head);
      expect(chain.length, `index ${String(index)}`).toBe(3);
      expect(final.pointers.tail, `index ${String(index)}`).toBe(chain[chain.length - 1]);
    }
  });
});

describe('Best, average and worst case: where the count landed', () => {
  const closing = (size: number, seed: number): string =>
    messages(caseAnalysis.run({ shape: 'random', size, seed })).at(-1) ?? '';

  it('does not say a count lies between two numbers it equals', () => {
    // [3, 4, 2, 1] costs exactly 6 comparisons, which is n(n−1)/2 for n = 4 — the worst case.
    expect(closing(4, 8)).toMatch(/the worst case's 6 exactly/);
    // Seed 80 at the same size shuffles to [1, 2, 3, 4]: the best case, 3 comparisons, 0 shifts.
    expect(closing(4, 80)).toMatch(/the best case's 3 exactly/);
    // And in between it still says between.
    expect(closing(12, 7)).toMatch(/between the best case's 11 and the worst case's 66/);
  });

  it('says it of every (size, seed) the fields allow', () => {
    let endpoints = 0;
    let middles = 0;
    for (let size = 4; size <= 12; size++) {
      for (let seed = 1; seed <= 99; seed++) {
        const said = closing(size, seed);
        const best = size - 1;
        const worst = (size * (size - 1)) / 2;
        const shown = /(\d+) comparisons?/.exec(said);
        const comparisons = Number(shown?.[1]);
        const label = `size ${String(size)} seed ${String(seed)}`;
        if (comparisons === best || comparisons === worst) {
          endpoints++;
          expect(said, label).toMatch(/exactly/);
          expect(said, label).not.toMatch(/between the best case/);
        } else {
          middles++;
          expect(said, label).toMatch(/between the best case/);
          expect(comparisons, label).toBeGreaterThan(best);
          expect(comparisons, label).toBeLessThan(worst);
        }
      }
    }
    // 52 of the 891 pairs land on an endpoint. If this falls to zero the sweep has stopped
    // reaching the case it is about.
    expect(endpoints).toBeGreaterThan(40);
    expect(middles).toBeGreaterThan(700);
  });
});

describe('Stable and unstable: the indices it promises', () => {
  /**
   * The page chose its closing sentence with one predicate and filled in the indices with
   * another, and the two were not complements: two identical values have the same key and the
   * same arrival, so neither "kept" nor "broke" held of them.
   */
  it('names an index whenever it says the order broke', () => {
    for (const values of [
      [10, 10, 20, 30],
      [11, 10, 20, 30],
      [30, 31, 20, 21, 10, 11],
      [10, 10, 10, 10],
      [59, 58, 57, 56],
    ]) {
      const trace = stabilityDemo.run({ values });
      const said = messages(trace).at(-1) ?? '';
      const label = JSON.stringify(values);
      if (said.includes('broke at ind')) {
        const list = /broke at indices? ([^—]*)—/.exec(said)?.[1]?.trim() ?? '';
        expect(list, label).not.toBe('');
        for (const part of list.split(', ')) {
          expect(Number.isInteger(Number(part)), `${label}: part "${part}"`).toBe(true);
        }
      } else {
        expect(said, label).toMatch(/nothing was disturbed/);
      }
    }
  });

  it('agrees with its own panel about whether the order was kept', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = stabilityDemo.generateInput(seed);
      const trace = stabilityDemo.run(input);
      const said = messages(trace).at(-1) ?? '';
      const kept = panel(trace, 'order')['unstable row kept it'];
      const label = `seed ${String(seed)}`;
      expect(said.includes('broke at ind'), label).toBe(kept === false);
      // The stable row is the page's whole point: insertion sort never disturbs equal keys.
      expect(panel(trace, 'order')['stable row kept arrival order'], label).toBe(true);
    }
  });
});

describe('d-ary heap: the trade at d = 2', () => {
  const closing = (values: number[], d: number): string =>
    messages(daryHeap.run({ values, d })).at(-1) ?? '';

  it('claims no saving over the structure it is', () => {
    const said = closing([4, 3, 2, 1], 2);
    expect(said).toMatch(/At d = 2 this is a binary heap/);
    expect(said).not.toMatch(/rather than the/);
    expect(said).not.toMatch(/walks fewer levels/);
  });

  it('claims no saving where there is none to claim', () => {
    // Five values at d = 3 is two levels deep, which is what a binary heap would be too.
    const said = closing([1, 2, 3, 4, 5], 3);
    expect(said).toMatch(/no depth saved here/);
  });

  it('still claims it where it is real', () => {
    const values = Array.from({ length: 20 }, (_, i) => 20 - i);
    const said = closing(values, 4);
    expect(said).toMatch(/rather than the 4 a binary heap would need/);
    expect(said).toMatch(/walks fewer levels/);
  });

  it('never claims a depth it did not save, at any d and size', () => {
    for (const d of [2, 3, 4, 5]) {
      for (let n = 1; n <= 21; n++) {
        const values = Array.from({ length: n }, (_, i) => n - i);
        const said = closing(values, d);
        const levels = Number(panel(daryHeap.run({ values, d }), 'shape').levels);
        const binary = Math.ceil(Math.log2(n + 1)) - 1;
        const label = `d = ${String(d)}, n = ${String(n)}`;
        if (said.includes('rather than the')) {
          expect(levels, label).toBeLessThan(binary);
          expect(d, label).toBeGreaterThan(2);
        }
      }
    }
  });
});
