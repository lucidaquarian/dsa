import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface CoinsInput {
  coins: number[];
  amount: number;
}

export const greedyCoinSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'coins',
      label: 'Coins',
      size: { min: 2, max: 4, default: 3 },
      range: [1, 12],
      distinct: true,
    },
    { kind: 'int', key: 'amount', label: 'Amount', range: [1, 30], default: 6 },
  ],
};

export const sortedCoins = (coins: readonly number[]): number[] =>
  [...new Set(coins.filter((c) => c > 0))].sort((a, b) => b - a);

/** How many coins the greedy rule uses, or null if it strands a remainder it cannot pay. */
export function greedyCount(coins: readonly number[], amount: number): number | null {
  let left = amount;
  let used = 0;
  for (const coin of sortedCoins(coins)) {
    while (coin <= left) {
      left -= coin;
      used++;
    }
  }
  return left === 0 ? used : null;
}

/** Fewest coins by the usual table, which is the answer greedy is being measured against. */
export function fewestCoins(coins: readonly number[], amount: number): number | null {
  const best = Array.from({ length: amount + 1 }, () => Infinity);
  best[0] = 0;
  for (let a = 1; a <= amount; a++)
    for (const coin of coins)
      if (coin <= a) best[a] = Math.min(best[a] ?? Infinity, (best[a - coin] ?? Infinity) + 1);
  const answer = best[amount] ?? Infinity;
  return answer === Infinity ? null : answer;
}

/** The coins an optimal solution uses, read back out of the same table. */
export function fewestCoinsPicked(coins: readonly number[], amount: number): number[] {
  const best = Array.from({ length: amount + 1 }, () => Infinity);
  const via = Array.from({ length: amount + 1 }, () => 0);
  best[0] = 0;
  for (let a = 1; a <= amount; a++)
    for (const coin of coins)
      if (coin <= a && (best[a - coin] ?? Infinity) + 1 < (best[a] ?? Infinity)) {
        best[a] = (best[a - coin] ?? Infinity) + 1;
        via[a] = coin;
      }
  if ((best[amount] ?? Infinity) === Infinity) return [];
  const picked: number[] = [];
  let left = amount;
  while (left > 0) {
    const coin = via[left] ?? 0;
    if (coin === 0) break;
    picked.push(coin);
    left -= coin;
  }
  return picked.sort((a, b) => b - a);
}

/**
 * Half the seeds use a coin system where the greedy rule is wrong for the amount asked. A page
 * that only ever shows greedy succeeding teaches the opposite of what the row is about, and
 * "take the largest that fits" looks like a proof rather than a guess that happens to work.
 */
export function generateGreedyCoins(seed: number): CoinsInput {
  const rng = createRng(seed);
  const wantGap = rng.next() < 0.5;
  for (let attempt = 0; attempt < 200; attempt++) {
    const count = rng.int(3, 4);
    const coins = [1];
    while (coins.length < count) {
      const coin = rng.int(2, 12);
      if (!coins.includes(coin)) coins.push(coin);
    }
    coins.sort((a, b) => a - b);
    const amount = rng.int(6, 25);
    const greedy = greedyCount(coins, amount);
    const fewest = fewestCoins(coins, amount);
    if (greedy === null || fewest === null) continue;
    if (wantGap === greedy > fewest) return { coins, amount };
  }
  // The textbook counterexample: greedy pays 4 + 1 + 1, but 3 + 3 is shorter.
  return { coins: [1, 3, 4], amount: 6 };
}

export interface KnapsackInput {
  weights: number[];
  values: number[];
  capacity: number;
}

export const fractionalSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'weights',
      label: 'Weights',
      size: { min: 2, max: 6, default: 5 },
      range: [1, 12],
    },
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 2, max: 6, default: 5 },
      range: [1, 30],
    },
    { kind: 'int', key: 'capacity', label: 'Capacity', range: [1, 40], default: 15 },
  ],
};

export interface Item {
  weight: number;
  value: number;
}

export const knapsackItems = (input: KnapsackInput): Item[] =>
  input.weights.map((weight, i) => ({
    weight: Math.max(1, weight),
    value: Math.max(1, input.values[i] ?? 1),
  }));

/**
 * A capacity that lands part-way through an item, and ratios that are not already in weight
 * order. Filling exactly, or having the best ratio also be the lightest, hides both of the
 * things the page is about — the cut and the reason for the sort.
 */
export function generateFractional(seed: number): KnapsackInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const size = rng.int(4, 5);
    const weights = Array.from({ length: size }, () => rng.int(2, 12));
    const values = Array.from({ length: size }, () => rng.int(4, 30));
    const total = weights.reduce((a, b) => a + b, 0);
    const capacity = rng.int(Math.ceil(total / 3), Math.floor((total * 2) / 3));
    const order = weights
      .map((weight, i) => ({ weight, ratio: (values[i] ?? 1) / weight }))
      .sort((a, b) => b.ratio - a.ratio);
    let left = capacity;
    let cut = false;
    for (const item of order) {
      if (item.weight <= left) {
        left -= item.weight;
        continue;
      }
      cut = left > 0;
      break;
    }
    const ratios = order.map((o) => o.ratio);
    const distinct = new Set(ratios.map((r) => r.toFixed(4))).size === ratios.length;
    if (cut && distinct) return { weights, values, capacity };
  }
  // Verified to fill three items and then cut the fourth.
  return { weights: [6, 3, 9, 5], values: [24, 18, 27, 15], capacity: 14 };
}

export interface JobsInput {
  profits: number[];
  deadlines: number[];
}

export const jobsSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'profits',
      label: 'Profits',
      size: { min: 2, max: 7, default: 6 },
      range: [1, 99],
    },
    {
      kind: 'intArray',
      key: 'deadlines',
      label: 'Deadlines (slots)',
      size: { min: 2, max: 7, default: 6 },
      range: [1, 6],
    },
  ],
};

export interface Job {
  id: string;
  profit: number;
  deadline: number;
}

export const jobList = (input: JobsInput): Job[] =>
  input.profits.map((profit, i) => ({
    id: String.fromCharCode(65 + i),
    profit: Math.max(1, profit),
    deadline: Math.max(1, Math.min(6, input.deadlines[i] ?? 1)),
  }));

/**
 * More jobs than slots, with at least one profitable job that has to be turned away. A set
 * where everything fits shows a schedule but no choosing.
 */
export function generateJobs(seed: number): JobsInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 200; attempt++) {
    const size = rng.int(5, 6);
    const slots = rng.int(3, 4);
    const profits = Array.from({ length: size }, () => rng.int(10, 90));
    const deadlines = Array.from({ length: size }, () => rng.int(1, slots));
    const jobs = jobList({ profits, deadlines });
    const fits = new Set(jobs.map((job) => job.deadline)).size;
    if (fits < 2) continue;
    // Something has to be refused: more jobs than the deadlines can hold.
    const capacity = Math.max(...jobs.map((job) => job.deadline));
    if (jobs.length > capacity + 1) return { profits, deadlines };
  }
  return { profits: [60, 100, 20, 40, 35], deadlines: [2, 1, 3, 2, 1] };
}
