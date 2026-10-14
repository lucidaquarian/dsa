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
      {
        kind: 'int',
        key: 'target',
        label,
        // The two users need different ceilings: a pair sum cannot exceed twice the
        // largest value, while a window limit is the sum of up to five neighbours.
        range: [range[0], sorted ? range[1] * 2 + 1 : range[1] * 5],
        default: 30,
      },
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

/**
 * Three values only, so the finished array reads as three bands rather than a gradient. They
 * start at 1 rather than 0 because the bars are drawn in proportion to their value, and a
 * zero draws as no bar at all.
 */
const FLAG: [number, number] = [1, 3];

export function flagSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values (1, 2 or 3)',
        size: { min: 3, max: 24, default: 14 },
        range: FLAG,
      },
    ],
  };
}

export function generateFlagInput(seed: number, size = 14): PlainArrayInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(FLAG[0], FLAG[1])) };
}

export interface RotationInput {
  values: number[];
  by: number;
}

export function rotationSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 24, default: 12 },
        range: RANGE,
      },
      { kind: 'int', key: 'by', label: 'Rotate left by', range: [0, 24], default: 4 },
    ],
  };
}

/**
 * Values plus a shift. The shift avoids 0 and multiples of the length, which rotate to the
 * array you started with and show nothing, and it is coprime with the length only sometimes,
 * so the cyclic version has more than one cycle to walk on some seeds.
 */
export function generateRotationInput(seed: number, size = 12): RotationInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const values = rng.shuffle(pool).slice(0, size);
  return { values, by: rng.int(1, size - 1) };
}

/**
 * Values drawn from a small pool so ties and near-ties are common. Two thirds of the time one
 * value is planted often enough to be a strict majority; the rest have none, which is the case
 * that shows why the vote needs a second pass to be trusted.
 */
export function generateMajorityInput(seed: number, size = 15): PlainArrayInput {
  const rng = createRng(seed);
  const pool = [3, 7, 12, 18, 24];
  const values = Array.from({ length: size }, () => pool[rng.int(0, pool.length - 1)] ?? 3);
  if (rng.next() < 0.67) {
    const winner = pool[rng.int(0, pool.length - 1)] ?? 3;
    const need = Math.floor(size / 2) + 1;
    const slots = rng.shuffle(Array.from({ length: size }, (_, i) => i)).slice(0, need);
    for (const at of slots) values[at] = winner;
  }
  return { values };
}

/** A small pool of positive values, so ties are common and a majority is readable at a glance. */
export function majoritySchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 25, default: 15 },
        range: [1, 30],
      },
    ],
  };
}

export interface SlotInput {
  values: number[];
  at: number;
  value: number;
}

/** Values plus the slot to read, write, insert at and delete from. */
export function slotSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 16, default: 8 },
        range: RANGE,
      },
      { kind: 'int', key: 'at', label: 'Index to work at', range: [0, 15], default: 3 },
      { kind: 'int', key: 'value', label: 'Value to write and insert', range: RANGE, default: 25 },
    ],
  };
}

export function generateSlotInput(seed: number, size = 8): SlotInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  const values = rng.shuffle(pool).slice(0, size);
  // never the last slot: shifting is the point, and the last slot shifts nothing
  return { values, at: rng.int(0, size - 2), value: rng.int(RANGE[0], RANGE[1]) };
}

export interface PushInput {
  values: number[];
  capacity: number;
}

/** The values to push, one at a time, and the capacity the store begins with. */
export function pushSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values to push',
        size: { min: 3, max: 20, default: 11 },
        range: RANGE,
      },
      { kind: 'int', key: 'capacity', label: 'Starting capacity', range: [1, 8], default: 1 },
    ],
  };
}

export function generatePushInput(seed: number, size = 11): PushInput {
  const rng = createRng(seed);
  const pool = Array.from({ length: RANGE[1] - RANGE[0] + 1 }, (_, i) => RANGE[0] + i);
  return { values: rng.shuffle(pool).slice(0, size), capacity: 1 };
}

export interface QueryInput {
  values: number[];
  from: number;
  to: number;
}

/** Values plus the stretch to total up. */
export function querySchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 20, default: 10 },
        range: RANGE,
      },
      { kind: 'int', key: 'from', label: 'Range start', range: [0, 19], default: 2 },
      { kind: 'int', key: 'to', label: 'Range end', range: [0, 19], default: 6 },
    ],
  };
}

export function generateQueryInput(seed: number, size = 10): QueryInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(RANGE[0], RANGE[1]));
  const from = rng.int(0, size - 2);
  return { values, from, to: rng.int(from + 1, size - 1) };
}

export interface UpdateInput {
  values: number[];
  updates: string;
}

/**
 * Range updates written out as text, so they can be edited and shared like any other input.
 * The format is `from-to:delta`, comma separated — for example `1-4:+5, 3-7:-2`.
 */
export function updateSchema(): InputSchema {
  return {
    fields: [
      {
        kind: 'intArray',
        key: 'values',
        label: 'Values',
        size: { min: 3, max: 20, default: 10 },
        range: [0, 20],
      },
      {
        kind: 'string',
        key: 'updates',
        label: 'Range updates (from-to:delta)',
        maxLength: 60,
        default: '1-4:+5, 3-7:-2, 0-2:+3',
      },
    ],
  };
}

export interface RangeUpdate {
  from: number;
  to: number;
  delta: number;
}

/** Tolerant on purpose: anything that does not parse, or falls outside the array, is dropped. */
export function parseUpdates(text: string, size: number): RangeUpdate[] {
  const out: RangeUpdate[] = [];
  for (const part of text.split(',')) {
    const m = /^\s*(\d+)\s*-\s*(\d+)\s*:\s*([+-]?\d+)\s*$/.exec(part);
    if (!m) continue;
    const from = Number(m[1]);
    const to = Number(m[2]);
    const delta = Number(m[3]);
    if (from > to || to >= size || delta === 0) continue;
    out.push({ from, to, delta });
  }
  return out;
}

export function generateUpdateInput(seed: number, size = 10): UpdateInput {
  const rng = createRng(seed);
  const values = Array.from({ length: size }, () => rng.int(0, 20));
  const updates = Array.from({ length: rng.int(2, 4) }, () => {
    const from = rng.int(0, size - 2);
    const to = rng.int(from + 1, size - 1);
    const delta = rng.int(1, 8) * (rng.next() < 0.3 ? -1 : 1);
    return `${String(from)}-${String(to)}:${delta > 0 ? '+' : ''}${String(delta)}`;
  }).join(', ');
  return { values, updates };
}
