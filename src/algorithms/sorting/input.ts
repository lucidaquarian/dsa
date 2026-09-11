import { createRng } from '@/engine/random';
import type { IntArrayField, InputSchema } from '@/engine/registry';
import type { SortInput } from './types';

/**
 * The schema a sorting page declares. `range` is a parameter because the radix pages generate
 * three-digit values — which is the entire point of a radix sort, and what gives it more than one
 * pass — while declaring `[1, 99]`. The Edit panel refuses anything outside the declared range, so
 * those two pages offered a box that would not accept the numbers already on screen.
 */
export function sortInputSchema(
  overrides: Partial<IntArrayField['size']> = {},
  range: [number, number] = [1, 99],
): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 2, max: 60, default: 16, ...overrides },
        range,
      },
    ],
  };
}

export function generateSortInput(
  seed: number,
  size = 16,
  range: [number, number] = [1, 99],
): SortInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(range[0], range[1])) };
}
