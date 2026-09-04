import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { PlainArrayInput } from './input';

export interface WindowInput extends PlainArrayInput {
  k: number;
}

const HEIGHTS: [number, number] = [1, 20];
const SIZE = { min: 4, max: 16, default: 10 };

export const heightsSchema = (label: string): InputSchema => ({
  fields: [{ kind: 'intArray', key: 'values', label, size: SIZE, range: HEIGHTS }],
});

export const windowSchema: InputSchema = {
  fields: [
    { kind: 'intArray', key: 'values', label: 'Values', size: SIZE, range: HEIGHTS },
    { kind: 'int', key: 'k', label: 'Window size', range: [1, SIZE.max], default: 3 },
  ],
};

/**
 * Values with no two adjacent equal, and never already sorted. A run that only ever climbs
 * leaves the stack untouched until the end, and one that only descends resolves every value
 * immediately — either way the page shows a single shape rather than the work.
 */
export function generateHeights(seed: number, size = SIZE.default): PlainArrayInput {
  const rng = createRng(seed);
  const build = (): number[] => {
    const out: number[] = [];
    for (let i = 0; i < size; i++) {
      let v = rng.int(HEIGHTS[0], HEIGHTS[1]);
      while (v === out[i - 1]) v = rng.int(HEIGHTS[0], HEIGHTS[1]);
      out.push(v);
    }
    return out;
  };
  const monotone = (a: readonly number[]): boolean =>
    a.every((v, i) => i === 0 || v >= (a[i - 1] ?? 0)) ||
    a.every((v, i) => i === 0 || v <= (a[i - 1] ?? 0));
  let values = build();
  for (let tries = 0; tries < 12 && monotone(values); tries++) values = build();
  return { values };
}

export function generateWindowInput(seed: number): WindowInput {
  const { values } = generateHeights(seed);
  const rng = createRng(seed + 977);
  // A window of 1 makes every value its own maximum, and a window of n asks one question.
  return { values, k: rng.int(2, Math.max(2, Math.min(5, values.length - 1))) };
}
