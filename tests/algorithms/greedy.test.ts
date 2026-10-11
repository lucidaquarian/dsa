import { describe, expect, it } from 'vitest';
import { coinChangeGreedy } from '@/algorithms/greedy/coinChangeGreedy';
import { fractionalKnapsack } from '@/algorithms/greedy/fractionalKnapsack';
import { jobSequencing } from '@/algorithms/greedy/jobSequencing';
import { jobList, knapsackItems, type KnapsackInput } from '@/algorithms/greedy/input';
import { sourceLines } from '@/engine/registry';
import type { Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const result = (state: unknown): Record<string, unknown> =>
  (state ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 14 }, (_, i) => i + 1);

/** Fewest coins by breadth-first search over remaining amounts — no table, no recursion. */
function fewestByBfs(coins: readonly number[], amount: number): number | null {
  const seen = new Set([amount]);
  let frontier = [amount];
  for (let depth = 0; frontier.length > 0; depth++) {
    if (frontier.includes(0)) return depth;
    const next: number[] = [];
    for (const left of frontier)
      for (const coin of coins) {
        const rest = left - coin;
        if (rest < 0 || seen.has(rest)) continue;
        seen.add(rest);
        next.push(rest);
      }
    frontier = next;
  }
  return null;
}

describe('Coin change: greedy against the table', () => {
  it('counts what the greedy rule really spends, and what the fewest really is', () => {
    for (const seed of SEEDS) {
      const input = coinChangeGreedy.generateInput(seed);
      const state = result(lastOf(coinChangeGreedy.run(input)).auxiliary.result?.state);
      // Greedy, written out plainly here rather than shared with the page.
      let left = input.amount;
      let used = 0;
      for (const coin of [...input.coins].sort((a, b) => b - a))
        while (coin <= left) {
          left -= coin;
          used++;
        }
      expect(state['greedy coins'], `seed ${String(seed)}`).toBe(used);
      expect(state['fewest possible']).toBe(fewestByBfs(input.coins, input.amount));
      expect(state['greedy optimal']).toBe(used === fewestByBfs(input.coins, input.amount));
    }
  });

  it('generates coin systems where greedy loses, as well as ones where it wins', () => {
    // A page that only ever shows greedy winning teaches that the rule is safe, which is the
    // opposite of what this row is for.
    const outcomes = SEEDS.map(
      (seed) =>
        result(
          lastOf(coinChangeGreedy.run(coinChangeGreedy.generateInput(seed))).auxiliary.result
            ?.state,
        )['greedy optimal'],
    );
    expect(new Set(outcomes)).toEqual(new Set([true, false]));
  });

  it('names a genuinely shorter way whenever it says greedy lost', () => {
    for (const seed of SEEDS) {
      const input = coinChangeGreedy.generateInput(seed);
      const state = result(lastOf(coinChangeGreedy.run(input)).auxiliary.result?.state);
      if (state['greedy optimal'] !== false) continue;
      const shorter = String(state['a shorter way'])
        .split(' + ')
        .map((part) => Number(part));
      expect(
        shorter.reduce((a, b) => a + b, 0),
        `seed ${String(seed)}`,
      ).toBe(input.amount);
      expect(shorter.length).toBeLessThan(Number(state['greedy coins']));
      for (const coin of shorter) expect(input.coins).toContain(coin);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = coinChangeGreedy.generateInput(seed);
      const a = coinChangeGreedy.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(coinChangeGreedy.run(input).events));
      expectValidLineReferences(coinChangeGreedy, a);
    }
  });
});

/** Best fractional load, found by trying every order of the items and cutting the last one. */
function bestByEveryOrder(items: readonly { weight: number; value: number }[], capacity: number) {
  const fill = (order: readonly { weight: number; value: number }[]): number => {
    let left = capacity;
    let worth = 0;
    for (const item of order) {
      if (item.weight <= left) {
        left -= item.weight;
        worth += item.value;
      } else {
        worth += item.value * (left / item.weight);
        break;
      }
    }
    return worth;
  };
  const orders = (rest: readonly { weight: number; value: number }[]): (typeof items)[] => {
    if (rest.length <= 1) return [rest];
    const out: (typeof items)[] = [];
    for (let i = 0; i < rest.length; i++) {
      const head = rest[i];
      if (!head) continue;
      for (const tail of orders([...rest.slice(0, i), ...rest.slice(i + 1)]))
        out.push([head, ...tail] as typeof items);
    }
    return out;
  };
  return orders(items).reduce((best, order) => Math.max(best, fill(order)), 0);
}

/**
 * The fill walked straight from the definition — best rate first, whole items while they fit,
 * and the first item that does not fit is the cut — so the ids can be named without reading
 * them back off the page. Nothing after the cut is examined, and those ids are `behind`.
 */
function fillByRate(input: KnapsackInput): {
  cut: string | null;
  behind: string[];
  worth: number;
} {
  const byRate = knapsackItems(input)
    .map((item, i) => ({ ...item, id: String.fromCharCode(65 + i) }))
    .sort((a, b) => b.value / b.weight - a.value / a.weight);
  let left = Math.max(1, Math.round(input.capacity));
  let worth = 0;
  for (let i = 0; i < byRate.length; i++) {
    const item = byRate[i];
    if (!item) continue;
    if (item.weight <= left) {
      left -= item.weight;
      worth += item.value;
      continue;
    }
    worth += item.value * (left / item.weight);
    return { cut: item.id, behind: byRate.slice(i + 1).map((rest) => rest.id), worth };
  }
  return { cut: null, behind: [], worth };
}

describe('Fractional knapsack', () => {
  it('carries as much value as the best of every possible order', () => {
    for (const seed of SEEDS) {
      const input = fractionalKnapsack.generateInput(seed);
      const state = result(lastOf(fractionalKnapsack.run(input)).auxiliary.result?.state);
      const best = bestByEveryOrder(knapsackItems(input), input.capacity);
      expect(Number(state['value carried']), `seed ${String(seed)}`).toBeCloseTo(best, 1);
    }
  });

  it('fills the bag exactly and never over-fills it', () => {
    for (const seed of SEEDS) {
      const input = fractionalKnapsack.generateInput(seed);
      const snapshot = lastOf(fractionalKnapsack.run(input));
      const weights = (snapshot.cells[0] ?? []).map((v) => Number(v));
      // Cells hold 1, 0, or the cut written as "left/weight".
      const taken = (snapshot.cells[3] ?? []).map((cell) => {
        const text = String(cell ?? 0);
        if (!text.includes('/')) return Number(text);
        const [top, bottom] = text.split('/');
        return Number(top) / Number(bottom);
      });
      const load = weights.reduce((sum, weight, i) => sum + weight * (taken[i] ?? 0), 0);
      expect(load, `seed ${String(seed)}`).toBeCloseTo(input.capacity, 6);
      for (const fraction of taken) {
        expect(fraction).toBeGreaterThanOrEqual(0);
        expect(fraction).toBeLessThanOrEqual(1);
      }
    }
  });

  it('generates loads that end mid-item, with rates in a different order from weights', () => {
    // Filling exactly to a boundary never shows the cut, and ratios that happen to follow the
    // weights make the sort look unnecessary.
    for (const seed of SEEDS) {
      const input = fractionalKnapsack.generateInput(seed);
      const state = result(lastOf(fractionalKnapsack.run(input)).auxiliary.result?.state);
      expect(state['item cut'], `seed ${String(seed)}`).not.toBe('—');
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = fractionalKnapsack.generateInput(seed);
      const a = fractionalKnapsack.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(fractionalKnapsack.run(input).events));
      expectValidLineReferences(fractionalKnapsack, a);
    }
  });

  /**
   * The step that refuses the items behind the cut, and where it is anchored.
   *
   * The listing `break`s the moment an item does not fit whole, so the highlight never returns to
   * the loop header and the leftovers are never looked at one at a time. The page used to say
   * otherwise: one step per leftover item, each anchored at line 4 — `for (const item of items) {`
   * — reading "The bag is full, so C is left behind entirely." That is a visit the reader cannot
   * find in the code in front of them, so it is now one step at the `break` naming them together.
   */
  it('refuses the leftovers once, at the break, naming every one of them', () => {
    const LOOP_HEADER = 4;
    const BREAK = 10;
    const INSIDE_LOOP = [6, 9];
    /** Every item id the sentence names — single capitals, so "With" is not read as an item. */
    const idsNamed = (message: string): string[] => [...(message.match(/\b[A-Z]\b/g) ?? [])].sort();

    // The anchor is only worth pinning if it really is the `break` the narration talks about.
    expect(sourceLines(fractionalKnapsack.source.ts)[BREAK - 1]?.trim()).toBe('break;');

    const cases: { label: string; input: KnapsackInput }[] = [
      // Measured: seeds 1, 4 and 9 each leave exactly one item behind the cut, which is the
      // singular sentence. No generated seed leaves two, and none leaves none, so the plural
      // and the empty branches need inputs by hand.
      ...[1, 4, 9].map((seed) => ({
        label: `seed ${String(seed)}`,
        input: fractionalKnapsack.generateInput(seed),
      })),
      // A goes in whole, B is cut at 4/10, and C and D are both behind it.
      {
        label: 'two behind the cut',
        input: { weights: [2, 10, 3, 4], values: [30, 20, 3, 4], capacity: 6 },
      },
      // Everything fits, so there is no cut and nothing to refuse.
      {
        label: 'nothing behind the cut',
        input: { weights: [2, 3], values: [10, 5], capacity: 20 },
      },
    ];

    for (const { label, input } of cases) {
      const { cut, behind, worth } = fillByRate(input);
      const events = fractionalKnapsack.run(input).events;

      // The regression: the loop header was the anchor of a refusal on every seed.
      expect(events.filter((ev) => ev.line === LOOP_HEADER).length, label).toBe(0);

      // One step for the break, never one per leftover item — and none at all when the whole
      // collection fits, because then the listing's loop runs out rather than breaking.
      const atBreak = events.filter((ev) => ev.line === BREAK);
      expect(atBreak.length, label).toBe(behind.length > 0 ? 1 : 0);

      if (behind.length > 0) {
        const named = idsNamed(atBreak[0]?.message ?? '');
        expect(
          named.filter((id) => id !== cut),
          label,
        ).toEqual([...behind].sort());
        // The leftovers are refused as a set, so a plural sentence for a single item (or the
        // other way round) is the page describing a step that did not happen.
        expect(atBreak[0]?.message, label).toContain(behind.length > 1 ? ' are ' : ' is ');
      }

      // Nothing inside the loop runs after the break, which is what makes the one step honest.
      const breakAt = events.findIndex((ev) => ev.line === BREAK);
      if (breakAt !== -1)
        expect(
          events.slice(breakAt + 1).filter((ev) => INSIDE_LOOP.includes(ev.line ?? 0)).length,
          label,
        ).toBe(0);

      // Checked alongside the narration so the anchoring cannot be satisfied by moving the cut.
      const state = result(lastOf(fractionalKnapsack.run(input)).auxiliary.result?.state);
      expect(Number(state['value carried']), label).toBeCloseTo(worth, 1);
      expect(state['item cut'], label).toBe(cut ?? '—');
    }
  });
});

/** Every subset of jobs in every free slot, which is the definition greedy claims to match. */
function bestProfit(jobs: readonly { profit: number; deadline: number }[]): number {
  const slots = Math.max(...jobs.map((job) => job.deadline), 1);
  let best = 0;
  const go = (i: number, taken: boolean[], profit: number): void => {
    if (i === jobs.length) {
      best = Math.max(best, profit);
      return;
    }
    const job = jobs[i];
    if (!job) return;
    for (let slot = job.deadline - 1; slot >= 0; slot--) {
      if (taken[slot] === true) continue;
      taken[slot] = true;
      go(i + 1, taken, profit + job.profit);
      taken[slot] = false;
    }
    go(i + 1, taken, profit);
  };
  go(
    0,
    Array.from({ length: slots }, () => false),
    0,
  );
  return best;
}

describe('Job sequencing with deadlines', () => {
  it('earns what the best possible schedule earns', () => {
    for (const seed of SEEDS) {
      const input = jobSequencing.generateInput(seed);
      const state = result(lastOf(jobSequencing.run(input)).auxiliary.result?.state);
      expect(Number(state.profit), `seed ${String(seed)}`).toBe(bestProfit(jobList(input)));
    }
  });

  it('schedules every job before its deadline, once, in one slot', () => {
    for (const seed of SEEDS) {
      const input = jobSequencing.generateInput(seed);
      const jobs = jobList(input);
      const snapshot = lastOf(jobSequencing.run(input));
      const row = (snapshot.cells[0] ?? []).map((v) => (v === null ? null : String(v)));
      const placed = row.filter((id) => id !== null);
      expect(new Set(placed).size).toBe(placed.length);
      row.forEach((id, slot) => {
        if (id === null) return;
        const job = jobs.find((candidate) => candidate.id === id);
        expect(job, `${id} is not one of the jobs`).toBeDefined();
        expect(job?.deadline ?? 0, `${id} runs too late`).toBeGreaterThan(slot);
      });
    }
  });

  it('has something to refuse on every generated set', () => {
    for (const seed of SEEDS) {
      const state = result(
        lastOf(jobSequencing.run(jobSequencing.generateInput(seed))).auxiliary.result?.state,
      );
      expect(Number(state.refused), `seed ${String(seed)}`).toBeGreaterThan(0);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = jobSequencing.generateInput(seed);
      const a = jobSequencing.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(jobSequencing.run(input).events));
      expectValidLineReferences(jobSequencing, a);
    }
  });
});
