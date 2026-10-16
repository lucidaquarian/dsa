import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import {
  chainCosts,
  chainDims,
  chainSchema,
  generateChain,
  type ChainInput,
} from './intervalInput';

const source = `function matrixChain(d: number[]): { cost: number; order: string } {
  const n = d.length - 1;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  const split = Array.from({ length: n }, () => new Array(n).fill(-1));
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      dp[i][j] = Infinity;
      for (let k = i; k < j; k++) {
        const cost = dp[i][k] + dp[k + 1][j] + d[i] * d[k + 1] * d[j + 1];
        if (cost < dp[i][j]) { dp[i][j] = cost; split[i][j] = k; }
      }
    }
  }
  const bracket = (i: number, j: number): string =>
    i === j ? 'M' + (i + 1) : '(' + bracket(i, split[i][j]) + bracket(split[i][j] + 1, j) + ')';
  return { cost: dp[0][n - 1], order: bracket(0, n - 1) };
}
`;

/** Short enough for a cell: 27000 fits, 1.2e5 is what a bigger number has to become. */
const short = (v: number): string =>
  v >= 100_000 ? v.toExponential(1).replace('e+', 'e') : String(v);

export const matrixChain = defineAlgorithm({
  id: 'matrix-chain-multiplication',
  name: 'Matrix chain multiplication',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n³)', average: 'O(n³)', worst: 'O(n³)' },
    space: 'O(n²)',
  },
  tags: ['interval-dp', '2d-table', 'parenthesisation', 'reconstruction'],
  source: { ts: source },
  inputSchema: chainSchema,
  generateInput: (seed) => generateChain(seed),
  run(input: ChainInput) {
    const d = chainDims(input);
    const n = d.length - 1;
    // Labels are the matrix each row and column stands for: M1 is d0 x d1, M2 is d1 x d2, and so
    // on. Three characters, which is what the grid's row-label column has room for.
    const labels = Array.from({ length: n }, (_, i) => `M${String(i + 1)}`);
    const t = GridTracer.empty(n, n, { rowLabels: labels, colLabels: labels, fill: null });
    const dp = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    const split = Array.from({ length: n }, () => Array.from({ length: n }, () => -1));
    const filled: CellRef[] = [];

    t.line(3).say(
      `${plural(n, 'matrix', 'matrices')} in a row, with sizes ` +
        `${d
          .map((x, i) => (i < n ? `${String(x)}x${String(d[i + 1] ?? 0)}` : ''))
          .filter(Boolean)
          .join(', ')}. ` +
        `Multiplying them is associative — every way of bracketing gives the same answer — but ` +
        `the arithmetic each way costs differs enormously. Cell [i][j] will hold the cheapest ` +
        `way to multiply Mi through Mj.`,
    );
    for (let i = 0; i < n; i++) {
      t.setCell(i, i, 0);
      filled.push([i, i]);
    }
    t.line(3)
      .say(`A single matrix costs nothing to multiply, so the diagonal is 0.`)
      .highlightCell([...filled], 'sorted');

    // The span being priced is the phase: one round per width, each built from the narrower ones.
    for (let len = 2; len <= n; len++) {
      t.line(5)
        .say(
          `Now the spans of ${String(len)} matrices. Wherever one of them is split, both halves ` +
            `are narrower spans the table already holds a price for.`,
        )
        .phase(`span ${String(len)}`);
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1;
        let best = Number.POSITIVE_INFINITY;
        let bestK = i;
        for (let k = i; k < j; k++) {
          const left = dp[i]?.[k] ?? 0;
          const right = dp[k + 1]?.[j] ?? 0;
          const join = (d[i] ?? 0) * (d[k + 1] ?? 0) * (d[j + 1] ?? 0);
          const cost = left + right + join;
          t.line(10)
            .say(
              `M${String(i + 1)}..M${String(j + 1)}, split after M${String(k + 1)}: ` +
                `${String(left)} + ${String(right)} + ` +
                `${String(d[i] ?? 0)}·${String(d[k + 1] ?? 0)}·${String(d[j + 1] ?? 0)} = ` +
                `${short(cost)}${cost < best ? ' — the best so far.' : '.'}`,
            )
            .dependency(
              [i, j],
              [
                [i, k],
                [k + 1, j],
              ],
            );
          if (cost < best) {
            best = cost;
            bestK = k;
          }
        }
        const row = dp[i];
        const cut = split[i];
        if (row) row[j] = best;
        if (cut) cut[j] = bestK;
        filled.push([i, j]);
        t.line(11)
          .say(
            `The cheapest way to multiply M${String(i + 1)} through M${String(j + 1)} costs ` +
              `${short(best)}, splitting after M${String(bestK + 1)}.`,
          )
          .setCell(i, j, best);
        // The whole group is re-emitted: a highlight replaces its style's group, so naming only
        // the newest cell would rub out every cell filled before it.
        t.highlightCell([...filled], 'sorted');
      }
    }

    // Read the bracketing back out of the split table rather than working it out again.
    const bracket = (i: number, j: number): string => {
      if (i === j) return `M${String(i + 1)}`;
      const k = split[i]?.[j] ?? i;
      return `(${bracket(i, k)}${bracket(k + 1, j)})`;
    };
    const answer = dp[0]?.[n - 1] ?? 0;
    const { worst } = chainCosts(d);
    t.pointer('i', null);
    t.line(17)
      .say(
        `${short(answer)} multiplications, bracketed as ${bracket(0, n - 1)}. The worst ` +
          `bracketing of the same chain costs ${short(worst)} — same answer, ` +
          `${String(Math.round((worst / Math.max(1, answer)) * 10) / 10)} times the arithmetic. ` +
          `The table is filled by increasing span rather than row by row, because a span can only ` +
          `be priced once both halves either side of its split already are.`,
      )
      .highlightCell([[0, n - 1]], 'found');
    t.auxiliary('result', 'map', {
      cheapest: answer,
      dearest: worst,
      order: bracket(0, n - 1),
    });
    return t.finish();
  },
});
