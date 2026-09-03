import { createRng } from '@/engine/random';
import type { InputSchema, IntArrayField } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellValue } from '@/engine/trace';

export interface NInput {
  n: number;
}

export interface ValuesInput {
  values: number[];
}

export interface CoinInput {
  coins: number[];
  amount: number;
}

export function nSchema(max: number, fallback: number): InputSchema {
  return { fields: [{ kind: 'int', key: 'n', label: 'n', range: [0, max], default: fallback }] };
}

export function generateN(seed: number, min: number, max: number): NInput {
  return { n: createRng(seed).int(min, max) };
}

export function valuesSchema(
  size: IntArrayField['size'],
  range: [number, number] = [1, 30],
  label = 'Values',
): InputSchema {
  return { fields: [{ kind: 'intArray', key: 'values', label, size, range }] };
}

export function generateValues(seed: number, size: number, range: [number, number]): ValuesInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(range[0], range[1])) };
}

export const coinSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'coins',
      label: 'Coins',
      size: { min: 1, max: 4, default: 3 },
      range: [1, 9],
      distinct: true,
    },
    { kind: 'int', key: 'amount', label: 'Amount', range: [1, 20], default: 11 },
  ],
};

/** Distinct coins in ascending order; the schema asks for distinct values, this guards hand edits. */
export function cleanCoins(coins: readonly number[]): number[] {
  return [...new Set(coins)].sort((a, b) => a - b);
}

export function generateCoins(seed: number): CoinInput {
  const rng = createRng(seed);
  const pool = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const count = rng.int(2, 4);
  const coins = pool.slice(0, count).sort((a, b) => a - b);
  return { coins, amount: rng.int(6, 20) };
}

/** Column labels 0..n-1 as strings. */
export const indexLabels = (n: number): string[] => Array.from({ length: n }, (_, i) => String(i));

/** A single-row table with index labels, empty until filled. */
export function rowTracer(rowLabel: string, n: number, fill: CellValue = null): GridTracer {
  return GridTracer.fromCells([Array.from({ length: n }, () => fill)], {
    rowLabels: [rowLabel],
    colLabels: indexLabels(n),
  });
}

/** A table with the given rows (all the same length) and index labels. */
export function tableTracer(rowLabels: string[], rows: CellValue[][]): GridTracer {
  const n = rows[0]?.length ?? 0;
  return GridTracer.fromCells(rows, { rowLabels, colLabels: indexLabels(n) });
}
