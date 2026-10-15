import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { GridTracer } from '@/engine/tracer';
import {
  applyDelta,
  assignmentSchema,
  costMatrix,
  generateAssignment,
  minUncovered,
  minimumCover,
  type AssignmentInput,
} from './assignmentInput';

const source = `function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const a = cost.map((row) => row.slice());
  for (const row of a) {
    const m = Math.min(...row);
    for (let j = 0; j < n; j++) row[j] -= m;
  }
  for (let j = 0; j < n; j++) {
    const m = Math.min(...a.map((row) => row[j]));
    for (let i = 0; i < n; i++) a[i][j] -= m;
  }
  for (;;) {
    const { rows, cols } = minimumCover(a);
    if (rows.size + cols.size === n) break;
    const d = minUncovered(a, rows, cols);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!rows.has(i) && !cols.has(j)) a[i][j] -= d;
        else if (rows.has(i) && cols.has(j)) a[i][j] += d;
      }
    }
  }
  return matchZeros(a);
}
`;

/** n! without overflowing into scientific notation for the sizes the panel allows. */
const factorial = (n: number): number => {
  let acc = 1;
  for (let k = 2; k <= n; k++) acc *= k;
  return acc;
};

export const hungarian = defineAlgorithm({
  id: 'hungarian',
  name: 'Hungarian algorithm (assignment problem)',
  category: 'graph',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n³)', average: 'O(n³)', worst: 'O(n³)' },
    space: 'O(n²)',
  },
  tags: ['assignment', 'matching', 'reduction', 'kőnig'],
  source: { ts: source },
  inputSchema: assignmentSchema,
  generateInput: (seed) => generateAssignment(seed),
  run(input: AssignmentInput) {
    const cost = costMatrix(input);
    const n = cost.length;
    const rowLabels = Array.from({ length: n }, (_, i) => `W${String(i + 1)}`);
    const colLabels = Array.from({ length: n }, (_, j) => `J${String(j + 1)}`);
    const t = GridTracer.fromCells(cost, { rowLabels, colLabels });
    const a = cost.map((row) => row.slice());
    const at = (i: number, j: number): number => a[i]?.[j] ?? 0;
    const rowOf = (i: number): number[] => a[i] ?? [];

    t.line(2)
      .say(
        `${String(n)} workers and ${String(n)} jobs. Pick one job each so the total is as small ` +
          `as it can be — there are ${String(factorial(n))} ways to do it.`,
      )
      .note('setup');

    // ---- subtract the smallest number in each row -------------------------------------------
    for (let i = 0; i < n; i++) {
      const m = Math.min(...rowOf(i));
      t.line(5)
        .say(
          `Row ${rowLabels[i] ?? ''} costs at least ${String(m)} whatever job it takes. ` +
            `Subtract ${String(m)} from the row.`,
        )
        .highlightCell(
          Array.from({ length: n }, (_, j) => [i, j] as CellRef),
          'active',
        );
      for (let j = 0; j < n; j++) {
        const next = at(i, j) - m;
        rowOf(i)[j] = next;
        t.line(6).setCell(i, j, next);
      }
    }

    // ---- and then in each column --------------------------------------------------------------
    // The row reduction is the axis's left end; the phases after it are the column reduction and
    // each round of the cover-and-adjust loop. The sentence is the tick's own: a bare note would
    // leave the frame showing the last row's narration, so the reader who clicks 'col reduce'
    // would be told about a row.
    t.line(8)
      .say(
        'Every row now has a zero in it. Do the same down each column: whatever a job costs at ' +
          'best comes off that column too, and the cheapest choice is still the cheapest.',
      )
      .phase('col reduce');
    for (let j = 0; j < n; j++) {
      const m = Math.min(...Array.from({ length: n }, (_, i) => at(i, j)));
      t.line(9)
        .say(
          m === 0
            ? `Column ${colLabels[j] ?? ''} already has a zero. Nothing to subtract.`
            : `Column ${colLabels[j] ?? ''} still costs at least ${String(m)}. Subtract it.`,
        )
        .highlightCell(
          Array.from({ length: n }, (_, i) => [i, j] as CellRef),
          'active',
        );
      for (let i = 0; i < n; i++) {
        const next = at(i, j) - m;
        rowOf(i)[j] = next;
        t.line(10).setCell(i, j, next);
      }
    }
    t.highlightCell([], 'active');

    // ---- cover the zeros, adjust, repeat ------------------------------------------------------
    const zeroCells = (): CellRef[] => {
      const out: CellRef[] = [];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (at(i, j) === 0) out.push([i, j]);
      return out;
    };
    let rounds = 0;
    let cover = minimumCover(a);
    while (rounds < 64) {
      const lines = cover.rows.size + cover.cols.size;
      const covered: CellRef[] = [];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (cover.rows.has(i) || cover.cols.has(j)) covered.push([i, j]);
        }
      }
      t.line(13)
        .say(
          `Cover every zero with as few lines as possible: ` +
            `${plural(lines, 'line')} for ${plural(zeroCells().length, 'zero', 'zeros')}.`,
        )
        .highlightCell(covered, 'muted');
      t.highlightCell(zeroCells(), 'found');
      if (lines >= n) {
        t.line(14)
          .say(
            `${plural(n, 'line')} for ${String(n)} rows: the zeros alone now hold one job per ` +
              `worker, and that choice is optimal.`,
          )
          .note('done');
        break;
      }
      const d = minUncovered(a, cover.rows, cover.cols);
      const uncovered: CellRef[] = [];
      const twice: CellRef[] = [];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const hits = (cover.rows.has(i) ? 1 : 0) + (cover.cols.has(j) ? 1 : 0);
          if (hits === 0) uncovered.push([i, j]);
          if (hits === 2) twice.push([i, j]);
        }
      }
      t.line(15)
        .say(
          `Only ${plural(lines, 'line')} for ${String(n)} rows, so the zeros cannot cover an ` +
            `assignment yet. The smallest uncovered number is ${String(d)}.`,
        )
        .highlightCell(uncovered, 'compare');
      t.highlightCell(twice, 'swap');
      applyDelta(a, cover.rows, cover.cols, d);
      for (const [i, j] of uncovered) t.line(18).setCell(i, j, at(i, j));
      for (const [i, j] of twice) t.line(19).setCell(i, j, at(i, j));
      t.line(18)
        .say(
          `Take ${String(d)} off every uncovered cell and add it back where two lines crossed. ` +
            `That is the same as taking ${String(d)} off every uncovered row and adding it back to ` +
            `every covered column, and an assignment takes one cell per row and per column — so ` +
            `every total shifts by the same amount and the best one is unchanged.`,
        )
        .phase(`adjust ${String(rounds + 1)}`);
      t.highlightCell([], 'compare');
      t.highlightCell([], 'swap');
      rounds++;
      cover = minimumCover(a);
    }

    // ---- read the assignment off the zeros, in the original numbers ---------------------------
    t.highlightCell([], 'muted');
    t.highlightCell([], 'found');
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) t.line(23).setCell(i, j, cost[i]?.[j] ?? 0);
    }
    const chosen: CellRef[] = [];
    let total = 0;
    for (let i = 0; i < n; i++) {
      const j = cover.matchOfRow[i] ?? -1;
      if (j < 0) continue;
      chosen.push([i, j]);
      total += cost[i]?.[j] ?? 0;
      t.line(23)
        .say(
          `${rowLabels[i] ?? ''} takes ${colLabels[j] ?? ''} at a cost of ${String(cost[i]?.[j] ?? 0)}.`,
        )
        .pathCell([...chosen]);
    }
    t.line(23)
      .say(
        `Total ${String(total)}, and no other assignment beats it. ` +
          `${String(factorial(n))} orderings, settled by two subtractions and ` +
          `${plural(rounds, 'adjustment')}.`,
      )
      .auxiliary('result', 'map', {
        total,
        rounds,
        orderings: factorial(n),
      });
    return t.finish();
  },
});
