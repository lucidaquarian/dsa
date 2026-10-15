import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GridTracer } from '@/engine/tracer';
import type { CellRef } from '@/engine/trace';
import { generateHull, hullSchema, hullShape, type HullInput } from './optimisationInput';

const source = `function minCost(m: number[], x: number[]): number[] {
  const dp = [0];
  const hull: Line[] = [{ slope: m[0], intercept: dp[0] }];
  let at = 0;                                        // the hull line that answered the last query
  for (let i = 1; i < x.length; i++) {
    while (at + 1 < hull.length && value(hull[at + 1], x[i]) <= value(hull[at], x[i])) at++;
    dp[i] = value(hull[at], x[i]);                   // x only grows, so at only moves right
    const line = { slope: m[i], intercept: dp[i] };
    while (hull.length >= 2 && never(hull[hull.length - 2], hull[hull.length - 1], line))
      { hull.pop(); if (at >= hull.length) at = hull.length - 1; }
    hull.push(line);
  }
  return dp;
}

function never(a: Line, b: Line, c: Line): boolean {
  // b sits above where a and c cross, so b is never the lowest line at any x at all
  return (c.intercept - a.intercept) * (a.slope - b.slope)
      <= (b.intercept - a.intercept) * (a.slope - c.slope);
}
`;

interface Line {
  index: number;
  slope: number;
  intercept: number;
}

/** b is above the crossing of a and c, so it is never the lowest line anywhere. */
function never(a: Line, b: Line, c: Line): boolean {
  return (
    (c.intercept - a.intercept) * (a.slope - b.slope) <=
    (b.intercept - a.intercept) * (a.slope - c.slope)
  );
}

export const convexHullTrick = defineAlgorithm({
  id: 'convex-hull-trick',
  name: 'Convex hull trick',
  category: 'dp',
  structure: 'grid',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['optimisation', 'lines', 'monotone-queries', 'amortised', '2d-table'],
  source: { ts: source },
  inputSchema: hullSchema,
  generateInput: (seed) => generateHull(seed),
  run(input: HullInput) {
    const { slopes, points, n } = hullShape(input);
    const rows = n - 1;
    const t = GridTracer.empty(rows, rows, {
      rowLabels: Array.from({ length: rows }, (_, r) => `x${String(r + 1)}`),
      colLabels: Array.from({ length: rows }, (_, c) => `L${String(c)}`),
      fill: null,
    });

    const dp = Array.from({ length: n }, () => 0);
    const value = (line: Line, x: number) => line.intercept + line.slope * x;
    const hull: Line[] = [{ index: 0, slope: slopes[0] ?? 0, intercept: 0 }];
    let at = 0;
    /** Line evaluations: what the hull performs, against one per candidate for the plain loop. */
    let hullEvals = 0;
    let naive = 0;
    let popped = 0;
    const showCost = () => {
      t.auxiliary('cost', 'map', { naive, hull: hullEvals, popped });
    };
    const evaluated: CellRef[] = [];
    const chosen: CellRef[] = [];
    const gone: CellRef[] = [];

    t.line(3)
      .say(
        `Each earlier answer j offers a line, y = dp[j] + m[j]·x, and dp[i] is the lowest of ` +
          `those lines at x = x[i]. Row x${String(1)} to x${String(rows)} is a query, column L0 ` +
          `to L${String(rows - 1)} is a line, and a cell is filled only when that line was ` +
          `actually evaluated. The plain loop fills every cell on or below the diagonal; watch ` +
          `how few this fills.`,
      )
      .highlightCell([], 'compare');
    showCost();

    for (let i = 1; i < n; i++) {
      const row = i - 1;
      const x = points[i] ?? 0;
      naive += i;

      const head = hull[at];
      if (head === undefined) break;
      let current = value(head, x);
      hullEvals += 1;
      evaluated.push([row, head.index]);
      t.line(7)
        .say(
          // The hull is seeded with one line and only grows once a query has been answered, so
          // the first query has no query behind it and nothing further along to step to.
          i === 1
            ? `Query at x = ${String(x)}. The hull holds one line so far, L${String(
                head.index,
              )}, so the pointer starts on its only entry: worth ${String(current)} here, with ` +
                `nothing yet to walk to.`
            : `Query at x = ${String(x)}. The line that answered the last query, L${String(
                head.index,
              )}, is worth ${String(current)} here — the walk starts where it left off, never ` +
                `back at the beginning.`,
        )
        .setCell(row, head.index, current);

      while (at + 1 < hull.length) {
        const next = hull[at + 1];
        if (next === undefined) break;
        const candidate = value(next, x);
        hullEvals += 1;
        evaluated.push([row, next.index]);
        t.line(6)
          .say(
            candidate <= current
              ? `L${String(next.index)} is worth ${String(candidate)} here, which is lower, so ` +
                  `the pointer steps on. It never steps back: the queries only move right and the ` +
                  `hull's slopes only fall.`
              : `L${String(next.index)} is worth ${String(candidate)} here, which is higher. The ` +
                  `walk stops — everything further along the hull is higher still.`,
          )
          .setCell(row, next.index, candidate);
        if (candidate > current) break;
        at += 1;
        current = candidate;
      }

      dp[i] = current;
      const winner = hull[at];
      chosen.push([row, winner?.index ?? 0]);
      t.highlightCell([...evaluated], 'compare');
      t.line(7)
        .say(
          `dp[${String(i)}] = ${String(current)}, from L${String(winner?.index ?? 0)}. ` +
            `${plural(hullEvals, 'evaluation')} so far against ${String(naive)} for the plain ` +
            `loop, which would have tried every one of the ${plural(i, 'line')} on offer.`,
        )
        .highlightCell([...chosen], 'path');
      t.pointer('at', [row, winner?.index ?? 0]);
      showCost();

      if (i >= rows) continue;
      const line: Line = { index: i, slope: slopes[i] ?? 0, intercept: current };
      while (hull.length >= 2) {
        const a = hull[hull.length - 2];
        const b = hull[hull.length - 1];
        if (a === undefined || b === undefined || !never(a, b, line)) break;
        hull.pop();
        popped += 1;
        if (at >= hull.length) at = hull.length - 1;
        for (let r = row; r < rows; r++) gone.push([r, b.index]);
        t.line(9)
          .say(
            `Adding L${String(i)} makes L${String(b.index)} pointless: it sits above where ` +
              `L${String(a.index)} and L${String(i)} cross, so there is no x anywhere at which ` +
              `it is the lowest. It leaves the hull and is never evaluated again.`,
          )
          .highlightCell([...gone], 'muted');
      }
      hull.push(line);
      t.line(11)
        .say(
          `L${String(i)} joins the hull, with slope ${String(line.slope)} and intercept ` +
            `${String(current)}. Its slope is the smallest so far, so it goes on the end and ` +
            `owns the far right of the picture.`,
        )
        .note(`hull holds ${plural(hull.length, 'line')}`);
      showCost();
    }

    const answer = dp[n - 1] ?? 0;
    t.line(13)
      .say(
        `dp[${String(n - 1)}] = ${String(answer)}, the same number the plain loop returns. The ` +
          `difference is the count: ${plural(hullEvals, 'line evaluation')} against ` +
          `${String(naive)}, with ${plural(popped, 'line')} discarded outright. Every filled ` +
          `cell is work done; every empty cell on or below the diagonal is work the hull ` +
          `skipped. The pointer only ever moves right, so across the whole run it moves at most ` +
          `once per line — which is why the total is linear rather than quadratic.`,
      )
      .highlightCell([], 'compare');
    t.pointer('at', null);
    t.highlightCell([...chosen], 'path');
    t.highlightCell([[rows - 1, hull[at]?.index ?? 0]], 'found');
    t.auxiliary('result', 'map', { 'dp last': answer, saved: naive - hullEvals });
    showCost();
    return t.finish();
  },
});
