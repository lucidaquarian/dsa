import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

export interface HeapInput {
  values: number[];
}

export const heapSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'values',
      label: 'Values',
      size: { min: 1, max: 15, default: 8 },
      range: [1, 99],
    },
  ],
};

export function generateHeapInput(seed: number, size = 8): HeapInput {
  const rng = createRng(seed);
  return { values: Array.from({ length: size }, () => rng.int(1, 99)) };
}

/** Min-heap order of `values`, computed without events (for algorithms that start from a heap). */
export function heapify(values: readonly number[], kind: 'min' | 'max' = 'min'): number[] {
  const a = values.slice();
  const better = (x: number, y: number) => (kind === 'min' ? x < y : x > y);
  const siftDown = (start: number) => {
    let i = start;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let best = i;
      if (l < a.length && better(a[l] ?? 0, a[best] ?? 0)) best = l;
      if (r < a.length && better(a[r] ?? 0, a[best] ?? 0)) best = r;
      if (best === i) return;
      const tmp = a[i] ?? 0;
      a[i] = a[best] ?? 0;
      a[best] = tmp;
      i = best;
    }
  };
  for (let i = Math.floor(a.length / 2) - 1; i >= 0; i--) siftDown(i);
  return a;
}
