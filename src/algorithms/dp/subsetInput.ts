import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/** Prices indexed by piece length (price[i] sells a piece of length i + 1) and a rod to cut. */
export interface RodInput {
  prices: number[];
  length: number;
}

/** Values to be signed, and the total those signed values must come to. */
export interface TargetSumInput {
  values: number[];
  target: number;
}

export const rodSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'prices',
      label: 'Price by length',
      size: { min: 1, max: 8, default: 6 },
      range: [1, 25],
    },
    { kind: 'int', key: 'length', label: 'Rod length', range: [1, 8], default: 6 },
  ],
};

export const targetSumSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 6, default: 5 },
      range: [1, 9],
    },
    { kind: 'int', key: 'target', label: 'Target', range: [-30, 30], default: 3 },
  ],
};

/** Best revenue for each rod length 0..n, and the first piece that achieved it. */
export function rodTable(prices: readonly number[], n: number): { best: number[]; cut: number[] } {
  const best = Array.from({ length: n + 1 }, () => 0);
  const cut = Array.from({ length: n + 1 }, () => 0);
  for (let len = 1; len <= n; len++) {
    for (let piece = 1; piece <= Math.min(len, prices.length); piece++) {
      const value = (prices[piece - 1] ?? 0) + (best[len - piece] ?? 0);
      if (value > (best[len] ?? 0)) {
        best[len] = value;
        cut[len] = piece;
      }
    }
  }
  return { best, cut };
}

/** The piece lengths the table's choices produce, longest-first from the whole rod. */
export function rodPieces(cut: readonly number[], n: number): number[] {
  const pieces: number[] = [];
  let len = n;
  while (len > 0) {
    const piece = cut[len] ?? 0;
    if (piece <= 0) break;
    pieces.push(piece);
    len -= piece;
  }
  return pieces;
}

/**
 * Prices whose best plan actually cuts, into pieces that are not all the same. "Sell it whole"
 * reduces the page to a table nobody needed; so, almost as badly, does "cut it into eight pieces
 * of length one", which is what an unconstrained draw keeps producing whenever the unit price
 * happens to be the best price per unit. Both answers are correct and neither shows the choice
 * the table exists to make, so the draw repeats until the optimum beats the whole-rod price and
 * uses at least two different lengths.
 */
export function generateRod(seed: number): RodInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const length = rng.int(5, 8);
    const prices = Array.from({ length }, () => rng.int(1, 22));
    const { best, cut } = rodTable(prices, length);
    const pieces = rodPieces(cut, length);
    if (pieces.length < 2) continue;
    if (new Set(pieces).size < 2) continue;
    if ((best[length] ?? 0) <= (prices[length - 1] ?? 0)) continue;
    return { prices, length };
  }
  // Verified below: the best plan is 2 + 3, worth 22, against 10 for the uncut rod.
  return { prices: [1, 5, 17, 9, 10], length: 5 };
}

/** Ways to give each value a plus or a minus so the signed values add to `target`. */
export function countSignings(values: readonly number[], target: number): number {
  let ways = 0;
  const walk = (i: number, sum: number): void => {
    if (i === values.length) {
      if (sum === target) ways++;
      return;
    }
    const v = values[i] ?? 0;
    walk(i + 1, sum + v);
    walk(i + 1, sum - v);
  };
  walk(0, 0);
  return ways;
}

/**
 * Values and a target that survive the parity and range checks and have more than one signing.
 * A target the reduction rejects outright never builds a table, and one with a single signing
 * makes counting look like searching, so both are drawn again.
 */
export function generateTargetSum(seed: number): TargetSumInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const values = Array.from({ length: rng.int(4, 5) }, () => rng.int(1, 8));
    const total = values.reduce((a, b) => a + b, 0);
    const target = rng.int(-6, 6);
    if (Math.abs(target) > total || (total + target) % 2 !== 0) continue;
    const positive = (total + target) / 2;
    if (positive < 3 || positive > 12) continue;
    if (countSignings(values, target) < 2) continue;
    return { values, target };
  }
  // Verified below: total 20, target 4, so the plus group must reach 12; two signings do.
  return { values: [3, 5, 4, 8], target: 4 };
}
