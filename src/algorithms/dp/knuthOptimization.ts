import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { generateMerge, mergePiles, mergeSchema, type MergeInput } from './optimisationInput';

const source = `function merge(w: number[]): number {
  const n = w.length;
  const dp = zeros(n, n), opt = diagonal(n);        // opt[i][j] is where the best split falls
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      const lo = opt[i][j - 1], hi = opt[i + 1][j]; // the neighbours' optima bracket this one
      let best = Infinity;
      for (let k = lo; k <= Math.min(hi, j - 1); k++) {
        const cost = dp[i][k] + dp[k + 1][j];
        if (cost < best) { best = cost; opt[i][j] = k; }
      }
      dp[i][j] = best + sum(w, i, j);               // joining the halves costs the whole span
    }
  }
  return dp[0][n - 1];
}
`;

export const knuthOptimization = defineAlgorithm({
  id: 'knuth-optimization',
  name: 'Knuth optimization',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)' },
    space: 'O(n²)',
  },
  tags: ['interval-dp', 'optimisation', 'quadrangle-inequality', 'monotone-split', '2d-table'],
  source: { ts: source },
  inputSchema: mergeSchema,
  generateInput: (seed) => generateMerge(seed),
  run(input: MergeInput) {
    const w = mergePiles(input);
    const n = w.length;
    const labels = Array.from({ length: n }, (_, i) => `p${String(i + 1)}`);
    const t = GridTracer.empty(n, n, { rowLabels: labels, colLabels: labels, fill: null });
    const prefix = [0];
    for (const x of w) prefix.push((prefix[prefix.length - 1] ?? 0) + x);
    const total = (i: number, j: number) => (prefix[j + 1] ?? 0) - (prefix[i] ?? 0);

    const dp = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
    const opt = Array.from({ length: n }, (_, i) => Array.from({ length: n }, () => i));
    const filled: CellRef[] = [];
    /** Splits an unbounded inner loop would try, and splits the window actually tries. */
    let naive = 0;
    let knuth = 0;
    const showCost = () => {
      t.auxiliary('cost', 'map', { naive, knuth });
    };

    t.line(3)
      .say(
        `Merge neighbouring piles until one is left. Merging two piles costs the number of ` +
          `stones in both, so the bill depends on the order: ${plural(n, 'pile')} of ` +
          `${w.join(', ')}. Cell [i][j] will hold the cheapest way to merge piles i to j, and ` +
          `the diagonal is free — a single pile is already merged.`,
      )
      .highlightCell([], 'compare');
    for (let i = 0; i < n; i++) {
      t.setCell(i, i, 0);
      filled.push([i, i]);
    }
    t.line(3)
      .say(
        `The plain interval DP tries every split of every span, which is ` +
          `${plural(n, 'pile')} cubed over six. Knuth's observation is that the best split of a ` +
          `span cannot be to the left of the best split of the span one shorter on the left, nor ` +
          `to the right of the one shorter on the right. That holds whenever the join cost obeys ` +
          `the quadrangle inequality, and a span total does.`,
      )
      .highlightCell([...filled], 'sorted');
    showCost();

    // One phase per span width, which is also the direction the brackets telescope in: the axis
    // names the diagonal being filled. The step exists to carry that label, so it is emitted only
    // at the sizes the axis will actually label: n piles make n - 1 diagonals, the axis shows at
    // most eight phases, and a run that emits nine or ten of them gets no ticks at all. Ten and
    // eleven piles — the top of `mergeSchema` — are therefore left plain on purpose, rather than
    // asking for labels and silently overflowing the count.
    const labelDiagonals = n - 1 <= 8;
    for (let len = 2; len <= n; len++) {
      if (labelDiagonals) {
        t.line(4)
          .say(
            `Now the spans of ${String(len)} piles, one diagonal of the table. Each one's bracket ` +
              `comes from the two spans of ${String(len - 1)} that overlap it.`,
          )
          .phase(`span ${String(len)}`);
      }
      for (let i = 0; i + len - 1 < n; i++) {
        const j = i + len - 1;
        const lo = Math.max(i, opt[i]?.[j - 1] ?? i);
        const hi = Math.max(lo, Math.min(j - 1, opt[i + 1]?.[j] ?? j - 1));
        const wide = j - i;
        const narrow = hi - lo + 1;
        naive += wide;
        knuth += narrow;

        const window: CellRef[] = [];
        const skipped: CellRef[] = [];
        for (let k = i; k < j; k++) {
          if (k >= lo && k <= hi) window.push([i, k]);
          else skipped.push([i, k]);
        }

        if (len > 2) {
          t.line(7)
            .say(
              `Piles ${String(i + 1)} to ${String(j + 1)}. The span one shorter on the left ` +
                `splits after pile ${String(lo + 1)}, the span one shorter on the right after ` +
                `pile ${String(hi + 1)}. This span's split cannot fall outside that bracket.`,
            )
            .dependency(
              [i, j],
              [
                [i, j - 1],
                [i + 1, j],
              ],
            );
          t.line(9)
            .say(
              skipped.length === 0
                ? `The bracket is the whole row here: ${plural(wide, 'split')} to try, and the ` +
                    `bound rules none of them out. It does not save on every span; it saves ` +
                    `because the brackets telescope down the table.`
                : `Without the bound this cell would try ${plural(wide, 'split')}. The bracket ` +
                    `leaves ${String(narrow)}: the greyed cells are splits nothing will ever look ` +
                    `at.`,
            )
            .highlightCell(skipped, 'muted');
          t.highlightCell(window, 'compare');
        }

        let best = Number.POSITIVE_INFINITY;
        let at = lo;
        for (let k = lo; k <= hi; k++) {
          const cost = (dp[i]?.[k] ?? 0) + (dp[k + 1]?.[j] ?? 0);
          if (cost < best) {
            best = cost;
            at = k;
          }
        }
        const value = best + total(i, j);
        const row = dp[i];
        const cut = opt[i];
        if (row) row[j] = value;
        if (cut) cut[j] = at;
        filled.push([i, j]);
        t.line(13)
          .say(
            `Cheapest is to split after pile ${String(at + 1)}: ${String(best)} for the two ` +
              `halves plus ${String(total(i, j))} to join them, so ${String(value)}.`,
          )
          .setCell(i, j, value);
        showCost();
      }
      t.highlightCell([...filled], 'sorted');
    }

    const answer = dp[0]?.[n - 1] ?? 0;
    const saved = naive - knuth;
    const ratio = Math.round((naive / Math.max(1, knuth)) * 10) / 10;
    t.line(16)
      .say(
        `Merging everything costs ${String(answer)}. The bound turned ${plural(
          naive,
          'split',
        )} into ${String(knuth)} — ${plural(saved, 'split')} never looked at, a factor of ` +
          `${String(ratio)}. At ${plural(n, 'pile')} that is a modest saving and the honest ` +
          `way to read it: the answers are identical either way, and only the count shows the ` +
          `bound did anything. What changes with size is the shape — the windows across a ` +
          `diagonal telescope, so their total is O(n²) against O(n³), and the factor is ` +
          `roughly n.`,
      )
      .highlightCell([], 'muted');
    t.highlightCell([], 'compare');
    t.highlightCell(
      filled.filter(([r, c]) => !(r === 0 && c === n - 1)),
      'sorted',
    );
    t.highlightCell([[0, n - 1]], 'found');
    t.auxiliary('result', 'map', { cost: answer, 'splits saved': saved });
    showCost();
    return t.finish();
  },
});
