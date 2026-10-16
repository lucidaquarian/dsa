import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { COLUMNS, generateLimit, sieveSchema, type LimitInput } from './input';

const source = `function sieve(limit: number): number[] {
  const composite = new Array(limit + 1).fill(false);
  for (let p = 2; p * p <= limit; p++) {
    if (composite[p]) continue;                   // already crossed out, so not prime
    for (let m = p * p; m <= limit; m += p) {     // smaller multiples were crossed already
      composite[m] = true;
    }
  }
  return range(2, limit).filter((n) => !composite[n]);
}
`;

export const sieveOfEratosthenes = defineAlgorithm({
  id: 'sieve-eratosthenes',
  name: 'Sieve of Eratosthenes',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n log log n)', average: 'O(n log log n)', worst: 'O(n log log n)' },
    space: 'O(n)',
  },
  tags: ['primes', 'sieve', 'crossing-out'],
  source: { ts: source },
  inputSchema: sieveSchema,
  generateInput: (seed) => generateLimit(seed),
  run(input: LimitInput) {
    const limit = Math.max(4, Math.min(120, Math.round(input.limit)));
    const rows = Math.ceil((limit - 1) / COLUMNS);
    const at = (n: number): CellRef => [Math.floor((n - 2) / COLUMNS), (n - 2) % COLUMNS];
    const cells: CellValue[][] = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: COLUMNS }, (_, c) => {
        const n = 2 + r * COLUMNS + c;
        return n <= limit ? n : null;
      }),
    );
    const t = GridTracer.fromCells(cells, {
      rowLabels: Array.from({ length: rows }, (_, r) => `${String(2 + r * COLUMNS)}–`),
      colLabels: Array.from({ length: COLUMNS }, (_, c) => String(c)),
    });

    const composite = Array.from({ length: limit + 1 }, () => false);
    const crossed: CellRef[] = [];
    let crossings = 0;
    // Steps of the inner loop, which is where starting at p² rather than 2p shows up: the set
    // of composites is the same either way, only the amount of work differs.
    let visits = 0;

    t.line(2)
      .say(
        `Every number from 2 to ${String(limit)}. Rather than testing each one for primality, ` +
          'cross out the multiples of each prime as it is found — what survives is prime, and ' +
          'nothing is ever divided.',
      )
      .note('start');

    for (let p = 2; p * p <= limit; p++) {
      if (composite[p]) {
        t.line(4)
          .say(
            `${String(p)} is already crossed out, so it is not prime and its multiples are ` +
              'crossed out too. Skip it.',
          )
          .highlightCell([at(p)], 'muted');
        continue;
      }
      // One pass per prime, which is the shape of the run: the ticks under the scrubber name the
      // prime whose multiples are being struck out, not the number the step happens to be on.
      t.line(3)
        .say(
          `${String(p)} survived, so it is prime. Cross out its multiples — starting at ` +
            `${String(p)}² = ${String(p * p)}, because anything smaller has a smaller factor and ` +
            'was crossed out already.',
        )
        .phase(`cross ${String(p)}`);
      t.line(3).highlightCell([at(p)], 'active');
      for (let m = p * p; m <= limit; m += p) {
        visits++;
        if (!composite[m]) {
          composite[m] = true;
          crossed.push(at(m));
          crossings++;
        }
        t.line(5)
          .say(`${String(m)} = ${String(p)} × ${String(m / p)}, so it is not prime.`)
          .highlightCell(crossed, 'muted');
      }
    }

    const primes: number[] = [];
    for (let n = 2; n <= limit; n++) if (!composite[n]) primes.push(n);

    t.highlightCell([], 'active');
    t.line(9)
      .say(
        `${plural(primes.length, 'prime')} up to ${String(limit)}. ${plural(crossings, 'number')} ` +
          `were crossed out in ${plural(visits, 'step')} — barely more than one step each, ` +
          'because starting every prime at its square skips the multiples that a smaller prime ' +
          'had already reached. No number was ever divided.',
      )
      .highlightCell(
        primes.map((p) => at(p)),
        'found',
      );
    t.auxiliary('result', 'map', {
      limit,
      primes: primes.length,
      'largest prime': primes[primes.length - 1] ?? '—',
      'numbers crossed out': crossings,
      'multiples visited': visits,
    });
    return t.finish();
  },
});
