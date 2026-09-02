import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { SearchInput } from './types';

const RANGE: [number, number] = [1, 99];

export function searchInputSchema(sorted: boolean): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 1, max: 40, default: 15 },
        range: RANGE,
        ...(sorted ? { sorted: true, distinct: true } : {}),
      },
      { kind: 'int', key: 'target', label: 'Target', range: RANGE, default: 42 },
    ],
  };
}

/**
 * Seeded input. Values are distinct and, when `sorted`, ascending. The target
 * is present about two thirds of the time so "not found" runs also appear.
 */
export function generateSearchInput(seed: number, sorted: boolean, size = 15): SearchInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const shuffled = rng.shuffle(pool);
  const values = shuffled.slice(0, size);
  if (sorted) values.sort((a, b) => a - b);
  const present = rng.next() < 0.67;
  const target = present
    ? (values[rng.int(0, size - 1)] ?? RANGE[0])
    : (shuffled[size] ?? RANGE[1]);
  return { values, target };
}
