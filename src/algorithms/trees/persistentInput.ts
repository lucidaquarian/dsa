import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export const LEAVES = 4;
export const DEPTH = 3;

export interface PersistentInput {
  values: number[];
  /** Index, value, index, value: the two point updates, each making a new version. */
  updates: number[];
}

export const persistentSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 4, max: 4, default: 4 },
      range: [1, 9],
    },
    {
      kind: 'intArray',
      key: 'updates',
      label: 'Updates (index, value, index, value)',
      size: { min: 4, max: 4, default: 4 },
      range: [0, 9],
    },
  ],
};

export function baseValues(input: PersistentInput): number[] {
  return Array.from({ length: LEAVES }, (_, i) => {
    const v = Math.round(input.values[i] ?? 1);
    return Number.isFinite(v) ? Math.min(9, Math.max(1, v)) : 1;
  });
}

export interface Update {
  at: number;
  value: number;
}

export function updatesOf(input: PersistentInput): Update[] {
  const raw = input.updates;
  return [0, 1].map((k) => ({
    at: Math.min(LEAVES - 1, Math.max(0, Math.round(raw[k * 2] ?? 0))),
    value: Math.min(9, Math.max(1, Math.round(raw[k * 2 + 1] ?? 1))),
  }));
}

/** The array as it stood at each version: the reference every query on this page is checked on. */
export function versionArrays(input: PersistentInput): number[][] {
  const out = [baseValues(input)];
  for (const u of updatesOf(input)) {
    const next = [...(out[out.length - 1] ?? [])];
    next[u.at] = u.value;
    out.push(next);
  }
  return out;
}

/**
 * Two updates that land in different halves of the array and really change the value there, so
 * the two new paths share the root and nothing below it — which is the picture the page is for.
 * Updates to the same leaf, or ones that write back the value already present, show no sharing
 * worth looking at.
 */
export function generatePersistent(seed: number): PersistentInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const values = Array.from({ length: LEAVES }, () => rng.int(1, 9));
    const first = rng.int(0, 1);
    const second = rng.int(2, 3);
    const firstValue = rng.int(1, 9);
    const secondValue = rng.int(1, 9);
    if (firstValue === values[first] || secondValue === values[second]) continue;
    return { values, updates: [first, firstValue, second, secondValue] };
  }
  return { values: [3, 1, 4, 1], updates: [1, 7, 3, 8] };
}
