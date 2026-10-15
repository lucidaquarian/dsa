import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { clampInt } from '@/engine/validate';
import {
  COLUMNS,
  generateSegment,
  MAX_SEGMENT_WIDTH,
  primesUpTo,
  segmentSchema,
  type SegmentInput,
} from './input';

const source = `function segmented(lo: number, hi: number): number[] {
  const base = sieve(Math.floor(Math.sqrt(hi)));  // every prime that can matter here
  const composite = new Array(hi - lo + 1).fill(false);
  for (const p of base) {
    let start = Math.max(p * p, Math.ceil(lo / p) * p);   // first multiple at or above lo and p²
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
    const low = clampInt(input.low, 2, 9000, 240);
    // Bounded: the trace holds a snapshot of every cell in the window at every step, so its
    // size grows with the square of the width. `segmentSchema` refuses a wider window at both
    // doors; this keeps a direct `run` call from building a trace that cannot fit in memory.
    const high = Math.min(
      clampInt(input.high, low + 1, 9200, low + 59),
      low + MAX_SEGMENT_WIDTH - 1,
    );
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
      const firstMult = Math.ceil(low / p) * p;
      const first = Math.max(p * p, firstMult);
      if (first > high) {
        t.line(5)
          .say(
            `The first multiple of ${String(p)} at or above ${String(low)} is ` +
              `${String(first)}, which is past the window. Nothing to cross out.`,
          )
          .note(`${String(p)} misses`);
        continue;
      }
      // The smallest multiple of p the window holds that this pass will not reach, p itself
      // aside: there is one exactly when it falls before `first`, which can only happen when
      // `first` is p squared — though p squared alone does not settle it, since at low = 280,
      // high = 299, p = 17 the first multiple at or above 280 is 289 as well and nothing is
      // skipped. Saying why those are skipped on a prime that skips none would be a claim about
      // nothing, so the clause is gated on that comparison and not on p squared.
      const earliest = firstMult === p ? firstMult + p : firstMult;
      t.line(5)
        .say(
          `For ${String(p)}, start at ${String(first)} — the later of ${String(p)}² and the ` +
            `first multiple of ${String(p)} at or above ${String(low)}.` +
            (earliest < first
              ? ` Every multiple of ${String(p)} below ${String(p)}² except ${String(p)} itself ` +
                `has a prime factor smaller than ${String(p)}, so an earlier base prime has ` +
                'already crossed out the ones in here.'
              : '') +
            ` The array index is ${String(first - low)}, not ${String(first)}: the offset is ` +
            'what keeps the memory small.',
        )
        .highlightCell([at(first)], 'active');
      for (let m = first; m <= high; m += p) {
        if (!composite[m - low]) {
          composite[m - low] = true;
          crossed.push(at(m));
          crossings++;
        }
        // The cell being crossed, not the whole list crossed so far: re-sending the accumulated
        // list on every step made the trace hold 1 + 2 + … + N cell references, quadratic in the
        // width while the window itself is linear. The carpet of crossed-out cells is re-sent
        // once per prime instead, below.
        t.line(7)
          .say(`${String(m)} = ${String(p)} × ${String(m / p)}.`)
          .highlightCell([at(m)], 'active');
      }
      t.highlightCell(crossed, 'muted');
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
