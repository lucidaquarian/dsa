import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/**
 * Seven distinct keys: enough for a tree three levels deep, which is the smallest shape where a
 * select descent actually turns both ways, and few enough that every node's size label still
 * has room under it.
 */
const RANGE: [number, number] = [10, 99];
const SIZE = { min: 3, max: 12, default: 7 };

export interface OrderStatsInput {
  values: number[];
  k: number;
  rankOf: number;
}

export const orderStatsSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Keys (insertion order)',
      size: SIZE,
      range: RANGE,
      distinct: true,
    },
    { kind: 'int', key: 'k', label: 'Select the k-th smallest', range: [1, SIZE.max], default: 3 },
    { kind: 'int', key: 'rankOf', label: 'Rank of key', range: RANGE, default: 50 },
  ],
};

/** Any k the panel can produce, pinned into `1 .. n`. */
export function clampRank(k: number, n: number): number {
  if (!Number.isFinite(k)) return 1;
  return Math.min(Math.max(Math.trunc(k), 1), Math.max(1, n));
}

export function generateOrderStatsInput(seed: number): OrderStatsInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const values = rng.shuffle(pool).slice(0, SIZE.default);
  const sorted = [...values].sort((a, b) => a - b);
  const n = values.length;
  const k = rng.int(1, n);
  // A different key from the one select lands on, so the two questions do not answer each other.
  const others = sorted.filter((v) => v !== sorted[k - 1]);
  const rankOf = others[rng.int(0, Math.max(0, others.length - 1))] ?? sorted[0] ?? RANGE[0];
  return { values, k, rankOf };
}
