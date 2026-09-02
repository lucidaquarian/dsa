import { createRng } from '@/engine/random';
import type { IntArrayField, InputSchema } from '@/engine/registry';
import type { SortInput } from './types';

export function sortInputSchema(overrides: Partial<IntArrayField['size']> = {}): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 2, max: 60, default: 16, ...overrides },
        range: [1, 99],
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
