import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface ArrayInput {
  values: number[];
  target: number;
}

export interface PlainArrayInput {
  values: number[];
}

const RANGE: [number, number] = [1, 40];
const SIGNED: [number, number] = [-20, 25];

/** Values plus a number the algorithm is aiming at, sorted when the technique needs it. */
export function targetSchema(sorted: boolean, label: string, range = RANGE): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 24, default: 12 },
        range,
        ...(sorted ? { sorted: true, distinct: true } : {}),
      },
      { kind: 'int', key: 'target', label, range: [range[0], range[1] * 3], default: 30 },
    ],
  };
}

/**
 * Seeded input. For the sorted techniques the target is a real pair sum about two thirds
 * of the time, so runs that find nothing also turn up.
 */
export function generateTargetInput(seed: number, sorted: boolean, size = 12): ArrayInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const values = rng.shuffle(pool).slice(0, size);
  if (sorted) values.sort((a, b) => a - b);
  if (!sorted) {
    // A limit picked without looking at the values leaves the window stuck at one or two;
    // taking the sum of a few neighbours makes a typical answer three to five wide.
    const width = rng.int(3, 5);
    const at = rng.int(0, Math.max(0, size - width));
    const limit = values.slice(at, at + width).reduce((a, b) => a + b, 0);
    return { values, target: limit };
  }

  const reachable = rng.next() < 0.67;
  const i = rng.int(0, size - 2);
  const j = rng.int(i + 1, size - 1);
  const target = reachable
    ? (values[i] ?? 0) + (values[j] ?? 0)
    : 2 * (values[size - 1] ?? RANGE[1]) + 1; // larger than any pair can reach
  return { values, target };
}

/** Values that may be negative, which is what makes a maximum-subarray question interesting. */
export function signedSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 24, default: 12 },
        range: SIGNED,
      },
    ],
  };
}

export function generateSignedInput(seed: number, size = 12): PlainArrayInput {
  const rng = createRng(seed);
  // a run that is all negative has a different answer worth seeing, so let it happen sometimes
  const allNegative = rng.next() < 0.15;
  const values = Array.from({ length: size }, () =>
    allNegative ? rng.int(SIGNED[0], -1) : rng.int(SIGNED[0], SIGNED[1]),
  );
  return { values };
}
