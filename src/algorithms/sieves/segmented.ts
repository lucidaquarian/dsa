import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { COLUMNS, generateSegment, primesUpTo, segmentSchema, type SegmentInput } from './input';

const source = `function segmented(lo: number, hi: number): number[] {
  const base = sieve(Math.floor(Math.sqrt(hi)));  // every prime that can matter here
  const composite = new Array(hi - lo + 1).fill(false);
  for (const p of base) {
    let start = Math.max(p * p, Math.ceil(lo / p) * p);   // first multiple inside the window
    for (let m = start; m <= hi; m += p) {
      composite[m - lo] = true;                   // offset, not the number itself
    }
  }
  return range(lo, hi).filter((n) => !composite[n - lo]);
}
`;

export const segmentedSieve = defineAlgorithm({
  id: 'segmented-sieve',
  name: 'Segmented sieve',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: {
      best: 'O((hi−lo) log log hi)',
      average: 'O((hi−lo) log log hi)',
      worst: 'O((hi−lo) log log hi)',
    },
    space: 'O(hi − lo + √hi)',
  },
  tags: ['primes', 'sieve', 'windowed'],
  source: { ts: source },
  inputSchema: segmentSchema,
  generateInput: (seed) => generateSegment(seed),
  run(input: SegmentInput) {
    const low = Math.max(2, Math.round(input.low));
    const high = Math.max(low + 1, Math.round(input.high));
    const width = high - low + 1;
    const rows = Math.ceil(width / COLUMNS);
    const at = (n: number): CellRef => [Math.floor((n - low) / COLUMNS), (n - low) % COLUMNS];
    const cells: CellValue[][] = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: COLUMNS }, (_, c) => {
        const n = low + r * COLUMNS + c;
        return n <= high ? n : null;
      }),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, r) => `${String(low + r * COLUMNS)}–`),
      colLabels: Array.from({ length: COLUMNS }, (_, c) => String(c)),
    });

    const root = Math.floor(Math.sqrt(high));
    const base = primesUpTo(root);
    const composite = Array.from({ length: width }, () => false);
    const crossed: CellRef[] = [];
    let crossings = 0;

    t.line(2)
      .say(
        `Only the window ${String(low)} to ${String(high)} is wanted, and a plain sieve would ` +
          `need an array of ${String(high)} entries to reach it. This one needs ` +
          `${String(width)}, plus the primes up to √${String(high)} = ${String(root)}: ` +
          `${base.join(', ')}. Nothing larger can have a multiple in here that is not already ` +
          'accounted for.',
      )
      .auxiliary(
        'base primes',
        'set',
        base.map((p) => String(p)),
      );

    for (const p of base) {
      const first = Math.max(p * p, Math.ceil(low / p) * p);
      if (first > high) {
        t.line(5)
          .say(
            `The first multiple of ${String(p)} at or above ${String(low)} is ` +
              `${String(first)}, which is past the window. Nothing to cross out.`,
          )
          .note(`${String(p)} misses`);
        continue;
      }
      t.line(5)
        .say(
          `For ${String(p)}, start at ${String(first)} — the first multiple of ${String(p)} ` +
            `inside the window. The array index is ${String(first - low)}, not ${String(first)}: ` +
            'the offset is what keeps the memory small.',
        )
        .highlightCell([at(first)], 'active');
      for (let m = first; m <= high; m += p) {
        if (!composite[m - low]) {
          composite[m - low] = true;
          crossed.push(at(m));
          crossings++;
        }
        t.line(7)
          .say(`${String(m)} = ${String(p)} × ${String(m / p)}.`)
          .highlightCell(crossed, 'muted');
      }
    }

    const primes: number[] = [];
    for (let n = low; n <= high; n++) if (!composite[n - low]) primes.push(n);

    t.highlightCell([], 'active');
    t.line(10)
      .say(
        `${plural(primes.length, 'prime')} in the window: ${primes.join(', ')}. ` +
          `${plural(base.length, 'base prime')} did the work and ${plural(crossings, 'number')} ` +
          `were crossed out, with ${String(width)} entries held rather than ${String(high)}. ` +
          'That is the whole point: a window anywhere on the number line costs its own size, ' +
          'not its distance from zero.',
      )
      .highlightCell(
        primes.map((p) => at(p)),
        'found',
      );
    t.auxiliary('result', 'map', {
      window: `${String(low)}–${String(high)}`,
      primes: primes.length,
      'base primes': base.length,
      'entries held': width,
      'a plain sieve would hold': high + 1,
    });
    return t.finish();
  },
});
