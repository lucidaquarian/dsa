import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';

/* ------------------------------------------------------ Knuth optimization */

export interface MergeInput {
  piles: number[];
}

export const MERGE_SIZE = { min: 5, max: 11, default: 8 };

export const mergeSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'piles',
      label: 'Pile sizes',
      size: MERGE_SIZE,
      range: [1, 20],
    },
  ],
};

export function mergePiles(input: MergeInput): number[] {
  const raw = input.piles
    .filter((p) => Number.isFinite(p))
    .map((p) => Math.max(1, Math.min(20, Math.round(p))));
  return raw.length >= MERGE_SIZE.min ? raw.slice(0, MERGE_SIZE.max) : [4, 9, 2, 7, 3, 8, 5];
}

export interface MergeReference {
  cost: number;
  dp: number[][];
  opt: number[][];
  /** Splits an unbounded inner loop tries: one per k in [i, j) for every span. */
  naiveSteps: number;
  /** Splits the Knuth bound leaves, derived from the optima the full search found. */
  knuthSteps: number;
}

/**
 * Merging neighbouring piles until one is left, cheapest first, by trying every split of every
 * span. Written from the definition — no bound, no window — and it also reports what the Knuth
 * window *would* have cost, computed from the optima this full search found. The page narrows
 * its own search and must land on both numbers.
 */
export function referenceMerge(weights: readonly number[]): MergeReference {
  const n = weights.length;
  const prefix = [0];
  for (const w of weights) prefix.push((prefix[prefix.length - 1] ?? 0) + w);
  const span = (i: number, j: number) => (prefix[j + 1] ?? 0) - (prefix[i] ?? 0);
  const dp = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
  const opt = Array.from({ length: n }, (_, i) => Array.from({ length: n }, () => i));
  let naiveSteps = 0;
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      let best = Number.POSITIVE_INFINITY;
      let at = i;
      for (let k = i; k < j; k++) {
        naiveSteps += 1;
        const cost = (dp[i]?.[k] ?? 0) + (dp[k + 1]?.[j] ?? 0);
        if (cost < best) {
          best = cost;
          at = k;
        }
      }
      const row = dp[i];
      const cut = opt[i];
      if (row) row[j] = best + span(i, j);
      if (cut) cut[j] = at;
    }
  }
  let knuthSteps = 0;
  for (let len = 2; len <= n; len++) {
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      const lo = Math.max(i, opt[i]?.[j - 1] ?? i);
      const hi = Math.min(j - 1, opt[i + 1]?.[j] ?? j - 1);
      knuthSteps += Math.max(1, hi - lo + 1);
    }
  }
  return { cost: dp[0]?.[n - 1] ?? 0, dp, opt, naiveSteps, knuthSteps };
}

/**
 * Piles uneven enough that the split point actually moves.
 *
 * Piles that are all alike put the optimum of every three-pile span at the same place relative to
 * the span, so the split point never moves as the page walks the diagonal, and the bracket
 * sliding is the lesson rather than the bracket existing. Requiring the length-three spans to put
 * their optimum at more than one offset from their own left end, and the window to leave at most
 * 70% of the splits the full search tries, keeps both halves of the lesson on screen.
 */
export function generateMerge(seed: number): MergeInput {
  const rng = createRng(seed);
  for (let attempt = 0; attempt < 400; attempt++) {
    const piles = Array.from({ length: MERGE_SIZE.default }, () => rng.int(1, 20));
    const { opt, naiveSteps, knuthSteps } = referenceMerge(piles);
    const n = piles.length;
    const splits = new Set(
      Array.from({ length: n - 2 }, (_, i) => opt[i]?.[i + 2] ?? 0).map((k, i) => k - i),
    );
    if (splits.size < 2) continue;
    if (knuthSteps > naiveSteps * 0.7) continue;
    return { piles };
  }
  return { piles: [4, 9, 2, 7, 3, 8, 5, 6] };
}

/* -------------------------------------------------------- convex hull trick */

export interface HullInput {
  slopes: number[];
  points: number[];
}

export const HULL_SIZE = { min: 5, max: 12, default: 12 };

export const hullSchema: InputSchema = {
  fields: [
    {
      kind: 'intArray',
      key: 'slopes',
      label: 'Line slopes (used in decreasing order)',
      size: HULL_SIZE,
      range: [1, 24],
    },
    {
      kind: 'intArray',
      key: 'points',
      label: 'Query points (used in increasing order)',
      size: HULL_SIZE,
      range: [1, 30],
    },
  ],
};

export interface HullShape {
  /** Slopes, strictly decreasing. */
  slopes: number[];
  /** Query points, strictly increasing. `points[0]` is unused: dp[0] is 0 by definition. */
  points: number[];
  n: number;
}

/** Distinct values only, in the order the trick needs them; both lists trimmed to one length. */
export function hullShape(input: HullInput): HullShape {
  const clean = (values: readonly number[], cap: number, sign: number) =>
    [
      ...new Set(
        values
          .filter((v) => Number.isFinite(v))
          .map((v) => Math.max(1, Math.min(cap, Math.round(v)))),
      ),
    ].sort((a, b) => sign * (a - b));
  let slopes = clean(input.slopes, 24, -1);
  let points = clean(input.points, 30, 1);
  const n = Math.min(slopes.length, points.length, HULL_SIZE.max);
  if (n < HULL_SIZE.min) {
    slopes = [21, 18, 15, 12, 10, 8, 6, 5, 4, 3, 2, 1];
    points = [1, 3, 5, 8, 11, 14, 17, 20, 23, 26, 28, 30];
    return { slopes, points, n: slopes.length };
  }
  return { slopes: slopes.slice(0, n), points: points.slice(0, n), n };
}

export interface HullReference {
  dp: number[];
  /** For each query, the line that answers it — by trying every line. */
  argmin: number[];
  /** Line evaluations an unbounded inner loop performs: one per candidate per query. */
  naiveSteps: number;
}

/**
 * The same recurrence with no hull at all: for each i, try every earlier j. Written from the
 * definition, and the only thing that decides what the answers are supposed to be.
 */
export function referenceHull(shape: HullShape): HullReference {
  const { slopes, points, n } = shape;
  const dp = Array.from({ length: n }, () => 0);
  const argmin = Array.from({ length: n }, () => 0);
  let naiveSteps = 0;
  for (let i = 1; i < n; i++) {
    let best = Number.POSITIVE_INFINITY;
    let at = 0;
    for (let j = 0; j < i; j++) {
      naiveSteps += 1;
      const value = (dp[j] ?? 0) + (slopes[j] ?? 0) * (points[i] ?? 0);
      if (value < best) {
        best = value;
        at = j;
      }
    }
    dp[i] = best;
    argmin[i] = at;
  }
  return { dp, argmin, naiveSteps };
}

/**
 * Slopes and query points where the best line keeps changing and some line is never best.
 *
 * If one line answers every query the pointer never moves and the hull never drops anything —
 * the page would show a queue being built and never used. Three different answers and at least
 * one line that is never the answer puts both the pointer's walk and a discarded line on screen.
 */
export function generateHull(seed: number): HullInput {
  const rng = createRng(seed);
  const size = HULL_SIZE.default;
  for (let attempt = 0; attempt < 400; attempt++) {
    const slopes = [...new Set(Array.from({ length: size + 6 }, () => rng.int(1, 24)))]
      .sort((a, b) => b - a)
      .slice(0, size);
    const points = [...new Set(Array.from({ length: size + 6 }, () => rng.int(1, 30)))]
      .sort((a, b) => a - b)
      .slice(0, size);
    if (slopes.length < size || points.length < size) continue;
    const shape = hullShape({ slopes, points });
    const { argmin } = referenceHull(shape);
    const used = new Set(argmin.slice(1));
    if (used.size < 3) continue;
    if (used.size >= size - 1) continue;
    return { slopes, points };
  }
  return {
    slopes: [21, 18, 15, 12, 10, 8, 6, 5, 4, 3, 2, 1],
    points: [1, 3, 5, 8, 11, 14, 17, 20, 23, 26, 28, 30],
  };
}
