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

export interface CapacityInput {
  values: number[];
  days: number;
}

/** Package weights in the order they must ship, plus how many days there are to ship them. */
export function capacitySchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Package weights (in order)',
        size: { min: 3, max: 16, default: 10 },
        range: [1, 20],
      },
      { kind: 'int', key: 'days', label: 'Days available', range: [1, 10], default: 4 },
    ],
  };
}

export function generateCapacityInput(seed: number, size = 10): CapacityInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(1, 20));
  // between two and half the packages, so the answer is neither the heaviest nor the total
  return { values, days: rng.int(2, Math.max(2, Math.floor(size / 2))) };
}

export interface PeakInput {
  values: number[];
}

/** Values that rise to one peak and then fall, which is what makes thirds work. */
export function peakSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (rise then fall)',
        size: { min: 3, max: 24, default: 13 },
        range: [1, 99],
      },
    ],
  };
}

/**
 * A strictly unimodal sequence. Both sides are built from distinct steps so no two
 * neighbours tie, which is the case that would make a comparison of thirds meaningless.
 */
export function generatePeakInput(seed: number, size = 13): PeakInput {
  const rng = createRng(seed);
  const at = rng.int(1, size - 2);
  const peak = rng.int(60, 99);
  const values: number[] = [];
  /**
   * A step down that leaves room for the `more` values still to be placed beyond the next one,
   * each of them at least 1 and each strictly below the one before — the strict decrease on both
   * sides is what makes the input unimodal, and the floor is what keeps it inside the field.
   *
   * The walk used to subtract 2 to 6 with nothing stopping it at the bottom of the declared
   * range, so a long side ran under 1 and past zero: at the default size of 13, six seeds in the
   * first three million generate a value the page's own field refuses (82741 is the first, with
   * a trailing 0), and at size 24, which the schema also allows, about one seed in four does —
   * the lowest seen being -52. The symptom is the one `schemaAgreement.test.ts` exists for: the
   * Edit panel refusing the numbers already on screen.
   */
  const stepDown = (from: number, more: number): number =>
    Math.max(1, Math.min(rng.int(2, 6), from - 1 - more));
  let v = peak;
  for (let i = at; i >= 0; i--) {
    values[i] = v;
    v -= stepDown(v, i - 1);
  }
  v = peak;
  for (let i = at + 1; i < size; i++) {
    v -= stepDown(v, size - 1 - i);
    values[i] = v;
  }
  return { values };
}

export interface RotatedInput {
  values: number[];
  by: number;
  target: number;
}

export function rotatedSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (sorted, then rotated)',
        size: { min: 3, max: 24, default: 12 },
        range: [1, 99],
        sorted: true,
        distinct: true,
      },
      { kind: 'int', key: 'by', label: 'Rotate left by', range: [0, 23], default: 5 },
      { kind: 'int', key: 'target', label: 'Target', range: [1, 99], default: 42 },
    ],
  };
}

/** The values sorted, then rotated left, so the pivot is wherever the rotation put it. */
export function rotated(values: number[], by: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return [];
  const k = ((by % n) + n) % n;
  return sorted.map((_, i) => sorted[(i + k) % n] ?? 0);
}

export function generateRotatedInput(seed: number, size = 12): RotatedInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: 99 }, (_, i) => i + 1);
  const values = rng
    .shuffle(pool)
    .slice(0, size)
    .sort((a, b) => a - b);
  const by = rng.int(1, size - 1);
  const present = rng.next() < 0.7;
  const target = present
    ? (values[rng.int(0, size - 1)] ?? 1)
    : (rng.shuffle(pool.filter((v) => !values.includes(v)))[0] ?? 100);
  return { values, by, target };
}
