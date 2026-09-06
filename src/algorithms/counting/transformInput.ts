import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/**
 * The transform is done in arithmetic modulo a prime rather than with complex numbers. It is the
 * same algorithm — the same butterfly, the same halving, the same n log n — with the primitive
 * nth root of unity taken from a finite field instead of the unit circle. The reason is that
 * every number on screen is then exact and two characters wide: e^(2πi/8) is 0.7071 + 0.7071i and
 * does not fit in a cell, and rounding it would put error bars on a page about an exact identity.
 */
export const MOD = 17;

/** 3 generates the whole group modulo 17, so 3² has order 8: the eighth root the transform needs. */
export const ROOT = 9;

export const SIZE = 8;

export interface TransformInput {
  values: number[];
}

export const transformSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: `Sequence (mod ${String(MOD)})`,
      size: { min: 8, max: 8, default: 8 },
      range: [0, MOD - 1],
    },
  ],
};

export function sequence(input: TransformInput): number[] {
  const raw = input.values
    .filter((v) => Number.isFinite(v))
    .map((v) => ((Math.round(v) % MOD) + MOD) % MOD);
  return Array.from({ length: SIZE }, (_, i) => raw[i] ?? 0);
}

export function power(base: number, exponent: number): number {
  let acc = 1;
  let b = base % MOD;
  let e = exponent;
  while (e > 0) {
    if (e % 2 === 1) acc = (acc * b) % MOD;
    b = (b * b) % MOD;
    e = Math.floor(e / 2);
  }
  return acc;
}

/** The transform straight from its definition: every output is a sum over every input. */
export function naiveTransform(a: readonly number[]): number[] {
  return a.map((_, k) => {
    let sum = 0;
    for (let j = 0; j < a.length; j++)
      sum = (sum + (a[j] ?? 0) * power(ROOT, (j * k) % SIZE)) % MOD;
    return sum;
  });
}

/** Index with its bits reversed: 1 (001) becomes 4 (100), so the halves interleave correctly. */
export function bitReversed(index: number, bits: number): number {
  let out = 0;
  for (let b = 0; b < bits; b++) out |= ((index >> b) & 1) << (bits - 1 - b);
  return out;
}

/**
 * A sequence that is not already its own transform and holds no zero, so every butterfly does
 * something. A run of equal values transforms to a single spike and shows none of the mixing.
 */
export function generateTransform(seed: number): TransformInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const values = Array.from({ length: SIZE }, () => rng.int(1, MOD - 1));
    const out = naiveTransform(values);
    if (new Set(values).size < 5) continue;
    if (out.includes(0)) continue;
    if (out.every((v, i) => v === values[i])) continue;
    return { values };
  }
  return { values: [3, 1, 4, 1, 5, 9, 2, 6] };
}
