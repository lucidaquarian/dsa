import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef, CellValue } from '@/engine/trace';
import { bracketSequences, catalanSchema, generateCatalan, type CatalanInput } from './input';

const source = `function catalan(n: number): number[] {
  const c = [1];                                  // one empty arrangement
  for (let i = 1; i <= n; i++) {
    let total = 0;
    for (let j = 0; j < i; j++) {
      total += c[j] * c[i - 1 - j];               // split by where the first pair closes
    }
    c[i] = total;
  }
  return c;
}
`;

/** Small enough to list in full, and large enough not to look like a coincidence. */
const SHOWN = 3;

export const catalanNumbers = defineAlgorithm({
  id: 'catalan-numbers',
  name: 'Catalan numbers',
  category: 'maths',
  structure: 'grid',
  complexity: { time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' }, space: 'O(n)' },
  tags: ['combinatorics', 'recurrence', 'convolution'],
  source: { ts: source },
  inputSchema: catalanSchema,
  generateInput: (seed) => generateCatalan(seed),
  run(input: CatalanInput) {
    const n = Math.max(0, Math.min(12, Math.round(input.n)));
    const columns = n + 1;
    const cells: CellValue[][] = [Array.from({ length: columns }, () => null)];
    const t = GridTracer.fromCells(cells, {
      rowLabels: ['C(n)'],
      colLabels: Array.from({ length: columns }, (_, i) => String(i)),
    });

    const c: number[] = [1];
    t.line(2)
      .say(
        `C(${String(SHOWN)}) counts the balanced bracket sequences of ${String(SHOWN)} pairs — ` +
          `there are ${String(bracketSequences(SHOWN).length)} of them, listed below. It also ` +
          'counts the binary trees on that many nodes, the triangulations of a polygon, and a ' +
          'dozen other things, which is why the sequence has a name.',
      )
      .auxiliary(`brackets of ${String(SHOWN)} pairs`, 'set', bracketSequences(SHOWN));
    t.line(2).say('C(0) is 1: there is exactly one arrangement of nothing.').setCell(0, 0, 1);
    t.highlightCell([[0, 0]], 'found');

    for (let i = 1; i <= n; i++) {
      const parts: string[] = [];
      let total = 0;
      const sources: CellRef[] = [];
      for (let j = 0; j < i; j++) {
        total += (c[j] ?? 0) * (c[i - 1 - j] ?? 0);
        parts.push(`${String(c[j] ?? 0)}×${String(c[i - 1 - j] ?? 0)}`);
        sources.push([0, j], [0, i - 1 - j]);
      }
      c[i] = total;
      t.line(6)
        .say(
          `C(${String(i)}): the first bracket closes somewhere, splitting the rest into what is ` +
            `inside it and what follows. Adding over every split gives ${parts.join(' + ')} = ` +
            `${String(total)}.`,
        )
        .setCell(0, i, total);
      t.dependency([0, i], sources);
    }

    const answer = c[n] ?? 1;
    // (2n choose n) / (n + 1), with the binomial built as a product so nothing overflows.
    const direct = Math.round(
      Array.from({ length: n }, (_, i) => (n + 1 + i) / (i + 1)).reduce((a, b) => a * b, 1) /
        (n + 1),
    );
    t.line(10)
      .say(
        `C(${String(n)}) = ${String(answer)}, from ${plural(n, 'round')} of the recurrence. The ` +
          'same number comes from the closed form C(n) = (2n choose n) / (n + 1), which is ' +
          `${String(direct)} — faster to compute, but it says nothing about why the count splits ` +
          'the way it does.',
      )
      .highlightCell([[0, n]], 'found');
    t.auxiliary('result', 'map', {
      n,
      'C(n)': answer,
      'from the closed form': direct,
      sequence: c.join(', '),
    });
    return t.finish();
  },
});
