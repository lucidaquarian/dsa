import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  bitReversed,
  generateTransform,
  MOD,
  naiveTransform,
  power,
  ROOT,
  sequence,
  SIZE,
  transformSchema,
  type TransformInput,
} from './transformInput';

const source = `function ntt(a: number[], w: number, p: number): number[] {
  bitReverse(a);
  for (let len = 2; len <= a.length; len *= 2) {
    const step = power(w, a.length / len, p);
    for (let i = 0; i < a.length; i += len) {
      let t = 1;
      for (let j = 0; j < len / 2; j++) {
        const u = a[i + j];
        const v = (a[i + j + len / 2] * t) % p;
        a[i + j] = (u + v) % p;
        a[i + j + len / 2] = (u - v + p) % p;
        t = (t * step) % p;
      }
    }
  }
  return a;
}
`;

export const fastTransform = defineAlgorithm({
  id: 'fast-fourier-transform',
  name: 'Fast Fourier transform (butterfly diagram)',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['divide-and-conquer', 'butterfly', 'roots-of-unity', 'convolution'],
  source: { ts: source },
  inputSchema: transformSchema,
  generateInput: (seed) => generateTransform(seed),
  run(input: TransformInput) {
    const values = sequence(input);
    const bits = Math.log2(SIZE);
    const stages = bits + 1;
    // One column per stage and one row per index, so a butterfly is a pair of arrows from two
    // cells of one column into two cells of the next — which is what the diagram is called after.
    const t = GridTracer.empty(SIZE, stages, {
      rowLabels: Array.from({ length: SIZE }, (_, i) => String(i)),
      colLabels: ['in', ...Array.from({ length: bits }, (_, s) => `s${String(s + 1)}`)],
    });

    let a = Array.from({ length: SIZE }, (_, i) => values[bitReversed(i, bits)] ?? 0);
    for (let i = 0; i < SIZE; i++) t.line(2).setCell(i, 0, a[i] ?? 0);
    t.line(2)
      .say(
        `The sequence, reordered so that each index sits where its bit-reversal says: ` +
          `${values.join(', ')} becomes ${a.join(', ')}. After that shuffle every butterfly ` +
          `joins two cells that are next to each other.`,
      )
      .highlightCell(
        Array.from({ length: SIZE }, (_, i) => [i, 0] as CellRef),
        'active',
      );

    let multiplies = 0;
    for (let stage = 0; stage < bits; stage++) {
      const len = 2 ** (stage + 1);
      const step = power(ROOT, SIZE / len);
      const col = stage + 1;
      // The stages are the phases of the run: the block length doubles at each one, and the tick
      // under the scrubber says which length is being joined.
      t.line(4)
        .say(
          `Stage ${String(stage + 1)}: join blocks of ${String(len)}. The twiddle factor steps by ` +
            `${String(ROOT)}^${String(SIZE / len)} = ${String(step)} within each block.`,
        )
        .phase(`blocks of ${String(len)}`);
      t.line(4).highlightCell([], 'active');
      const next = [...a];
      for (let i = 0; i < SIZE; i += len) {
        let twiddle = 1;
        for (let j = 0; j < len / 2; j++) {
          const top = i + j;
          const bottom = i + j + len / 2;
          const u = a[top] ?? 0;
          const v = ((a[bottom] ?? 0) * twiddle) % MOD;
          multiplies++;
          next[top] = (u + v) % MOD;
          next[bottom] = (u - v + MOD) % MOD;
          t.line(9)
            .say(
              `Rows ${String(top)} and ${String(bottom)}: ${String(a[bottom] ?? 0)} × ` +
                `${String(twiddle)} = ${String(v)}, so the pair becomes ` +
                `${String(u)} + ${String(v)} = ${String(next[top] ?? 0)} and ` +
                `${String(u)} − ${String(v)} = ${String(next[bottom] ?? 0)}.`,
            )
            .dependency(
              [top, col],
              [
                [top, col - 1],
                [bottom, col - 1],
              ],
            );
          t.line(10).setCell(top, col, next[top] ?? 0);
          t.line(11).setCell(bottom, col, next[bottom] ?? 0);
          twiddle = (twiddle * step) % MOD;
        }
      }
      a = next;
    }

    const naive = SIZE * SIZE;
    t.line(16)
      .say(
        `The transform: ${a.join(', ')}. ` +
          `${plural(multiplies, 'multiplication')} rather than the ${String(naive)} of summing ` +
          `every input into every output — one per butterfly, and there are n/2 butterflies in ` +
          `each of the ${plural(bits, 'stage')}. Three of these transforms and ${String(SIZE)} ` +
          `pointwise products multiply two polynomials, which is what the saving is spent on.`,
      )
      .pathCell(Array.from({ length: SIZE }, (_, i) => [i, stages - 1] as CellRef));
    t.auxiliary('cost', 'map', {
      multiplies,
      'every pair': naive,
      stages: bits,
    });
    return t.finish();
  },
});

/** Exported so a test can compare the drawn result against the definition without re-running it. */
export const referenceTransform = naiveTransform;
