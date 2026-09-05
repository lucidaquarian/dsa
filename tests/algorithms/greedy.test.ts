import { describe, expect, it } from 'vitest';
import { coinChangeGreedy } from '@/algorithms/greedy/coinChangeGreedy';
import { fractionalKnapsack } from '@/algorithms/greedy/fractionalKnapsack';
import { jobSequencing } from '@/algorithms/greedy/jobSequencing';
import { jobList, knapsackItems } from '@/algorithms/greedy/input';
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
