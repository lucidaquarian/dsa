import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { clampInt } from '@/engine/validate';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import {
  generateWitnessCandidate,
  numberSchema,
  powerMod,
  splitOdd,
  type NumberInput,
} from './input';

const source = `function millerRabin(n: number, bases: number[]): boolean {
  const { d, s } = splitOdd(n - 1);                // n − 1 = d · 2^s with d odd
  for (const a of bases) {
    let x = power(a, d, n);
    if (x === 1 || x === n - 1) continue;          // this base says nothing against n
    let witness = true;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1) { witness = false; break; } // a square root of 1 that is allowed
    }
    if (witness) return false;                     // a is a witness: n is composite
  }
  return true;                                     // probably prime, on these bases
}
`;

const BASES = [2, 3, 5, 7] as const;

export const millerRabin = defineAlgorithm({
  id: 'miller-rabin',
  name: 'Miller-Rabin witnesses',
  category: 'maths',
  structure: 'grid',
  complexity: {
    time: { best: 'O(k log n)', average: 'O(k log n)', worst: 'O(k log n)' },
    space: 'O(1)',
  },
  tags: ['primes', 'probabilistic', 'conceptual'],
  source: { ts: source },
  inputSchema: numberSchema,
  generateInput: (seed) => generateWitnessCandidate(seed),
  run(input: NumberInput) {
    // `clampInt`, not `Math.max`: an input that omits the field is legal (see
    // engine/validate.ts), and `Math.max(3, NaN) | 1` is 1 — the bitwise OR coerces NaN to 0 and
    // undoes the clamp — after which `splitOdd(0)` halves zero for ever.
    const n = clampInt(input.n, 3, 99999, 899) | 1;
    const { d, s } = splitOdd(n - 1);
    const columns = s + 1;
    const cells: CellValue[][] = BASES.map(() => Array.from({ length: columns }, () => null));
    const t = GridTracer.fromCells(cells, {
      rowLabels: BASES.map((a) => `a=${String(a)}`),
      colLabels: Array.from({ length: columns }, (_, r) =>
        r === 0 ? 'a^d' : `squared ${String(r)}×`,
      ),
    });

    t.line(2)
      .say(
        `${String(n)} − 1 = ${String(d)} × 2^${String(s)}. If ${String(n)} were prime, then for ` +
          `any base a either a^${String(d)} ≡ 1, or one of its repeated squarings hits ` +
          `${String(n - 1)} before reaching 1 — those are the only square roots of 1 a prime ` +
          'allows. A base where neither happens is a witness that the number is composite.',
      )
      .note('setup');

    let witness: number | null = null;
    const passed: CellRef[] = [];

    for (let row = 0; row < BASES.length; row++) {
      const a = BASES[row] ?? 2;
      if (a % n === 0) continue;
      let x = powerMod(a, d, n);
      t.setCell(row, 0, x);
      let settled = x === 1 || x === n - 1;
      // No phase note per base, deliberately. `if (a % n === 0) continue` above skips a base for
      // real: n = 3 runs bases 2, 5, 7 and n = 5 runs 2, 3, 7. Below `lg` a label within 9% of the
      // last one kept is dropped, so a thinned-out 'base 3' would read as a base the page skipped,
      // and the two cannot be told apart — measured over odd n in 3..20001, 11 values hide
      // 'base 3' that way, and every one of them renders the same `base 2 | base 5 | base 7` that
      // n = 3 renders honestly. The ticks would also be missing from the page as it opens: a
      // composite stops at the base that witnesses it, and 7733 of those 10000 n stop at the first
      // one — n = 899, the default, among them, since 899 is 29 × 31.
      t.line(4)
        .say(
          `Base ${String(a)}: ${String(a)}^${String(d)} mod ${String(n)} = ${String(x)}` +
            (settled
              ? `, which is ${x === 1 ? '1' : String(n - 1)}. This base says nothing against ` +
                `${String(n)}.`
              : '. Not 1 and not n − 1, so keep squaring.'),
        )
        .highlightCell([[row, 0]], settled ? 'found' : 'compare');
      if (settled) {
        passed.push([row, 0]);
        continue;
      }
      for (let r = 1; r < s; r++) {
        x = (x * x) % n;
        t.setCell(row, r, x);
        if (x === n - 1) {
          settled = true;
          t.line(9)
            .say(
              `Squared again: ${String(x)} = n − 1. That is an allowed square root of 1, so ` +
                `base ${String(a)} lets ${String(n)} off.`,
            )
            .highlightCell([[row, r]], 'found');
          passed.push([row, r]);
          break;
        }
        t.line(8)
          .say(`Squared again: ${String(x)}. Still neither 1 nor n − 1.`)
          .highlightCell([[row, r]], 'compare');
      }
      if (!settled) {
        witness = a;
        t.line(11)
          .say(
            `Base ${String(a)} ran out of squarings without ever reaching ${String(n - 1)}. If ` +
              `${String(n)} were prime that could not happen, so ${String(n)} is composite — ` +
              'and this is a proof, not a guess.',
          )
          .highlightCell([[row, columns - 1]], 'error');
        break;
      }
    }

    t.highlightCell([], 'compare');
    if (witness !== null) {
      t.auxiliary('result', 'map', {
        n,
        composite: true,
        witness,
        'n − 1 as d·2^s': `${String(d)}·2^${String(s)}`,
      });
      return t.finish();
    }

    t.line(13)
      .say(
        `No witness among ${BASES.join(', ')}, so ${String(n)} is probably prime. "Probably" is ` +
          'the honest word: each base that finds nothing cuts the chance of a composite ' +
          'slipping through to at most a quarter, and these four bases happen to be exact below ' +
          '3,215,031,751, the smallest composite all four miss — but a random base makes it a ' +
          'probabilistic test, not a proof.',
      )
      .highlightCell(passed, 'found');
    t.auxiliary('result', 'map', {
      n,
      'probably prime': true,
      'bases tried': plural(BASES.length, 'base'),
      'n − 1 as d·2^s': `${String(d)}·2^${String(s)}`,
    });
    return t.finish();
  },
});
