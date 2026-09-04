import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { SortInput } from './types';

/**
 * Small non-negative values. Distribution sorts index by the value itself, so the range
 * matters as much as the length — a wide range makes the counting array dwarf the input,
 * which is the trade these pages exist to show.
 */
export function smallValueSchema(max: number, size = 14): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: `Values (0–${String(max)})`,
        size: { min: 2, max: 30, default: size },
        range: [0, max],
      },
    ],
  };
}

export function generateSmallValueInput(seed: number, max: number, size = 14): SortInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(0, max)) };
}

/** Buckets as they will end up, so the grid can be sized before anything is drawn into it. */
export function bucketsOf(
  values: number[],
  slotOf: (value: number) => number,
  count: number,
): {
  buckets: number[][];
  widest: number;
} {
  const buckets: number[][] = Array.from({ length: count }, () => []);
  for (const v of values) buckets[slotOf(v)]?.push(v);
  return { buckets, widest: Math.max(1, ...buckets.map((b) => b.length)) };
}

/** Digit `place` of `value`, counting from the least significant (place 0 is the units). */
export function digitAt(value: number, place: number): number {
  return Math.floor(value / 10 ** place) % 10;
}

/** How many digits the largest value has, which is how many passes LSD radix needs. */
export function digitsIn(values: number[]): number {
  const largest = Math.max(0, ...values);
  return largest === 0 ? 1 : Math.floor(Math.log10(largest)) + 1;
}

/**
 * The widest any bucket ever gets across every pass, so the grid can be sized once. Grids
 * have fixed dimensions, and a pass that overflowed the grid it was drawn into would have to
 * silently drop values.
 */
export function widestAcrossPasses(values: number[]): number {
  let widest = 1;
  let order = [...values];
  for (let place = 0; place < digitsIn(values); place++) {
    const counts = Array.from({ length: 10 }, () => 0);
    for (const v of order) {
      const d = digitAt(v, place);
      counts[d] = (counts[d] ?? 0) + 1;
    }
    widest = Math.max(widest, ...counts);
    order = [...order].sort((a, b) => digitAt(a, place) - digitAt(b, place));
  }
  return widest;
}
