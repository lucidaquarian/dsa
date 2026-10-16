import { plural } from '@/engine/describe';
import { createTreeSnapshot } from '@/engine/reducers/tree';
import { gridFromCells } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { labelFor, type Point } from './points';
import {
  PLANE,
  arrangementCandidates,
  cellOf,
  clampCount,
  generalPositionPoints,
  planeColLabels,
  planeRowLabels,
  pointOf,
  rectCells,
  showDistance,
  spatialSchema,
  squaredDistance,
  type SpatialInput,
} from './spatial';

const source = `function closestPair(points: Point[]): Pair {
  points.sort((a, b) => a.x - b.x);            // sorted by x once, up front
  return recurse(points);
}

function recurse(p: Point[]): Pair {
  if (p.length <= 3) return everyPair(p);      // three points is three pairs
  const mid = p.length >> 1;
  const line = p[mid].x;                       // the dividing line
  const left = recurse(p.slice(0, mid));
  const right = recurse(p.slice(mid));
  let best = closer(left, right);
  const d = best.gap;                          // nothing further than d can win
  const strip = p.filter((q) => Math.abs(q.x - line) < d);
  strip.sort((a, b) => a.y - b.y);
  for (let i = 0; i < strip.length; i++)
    for (let j = i + 1; j < strip.length && strip[j].y - strip[i].y < d; j++)
      if (gap(strip[i], strip[j]) < best.gap) best = pair(strip[i], strip[j]);
  return best;
}
`;

const MAP = 'plane';
const CALLS = 'calls';
const SIZE = { min: 6, max: 12, default: 12 };

interface Pair {
  a: number;
  b: number;
  squared: number;
}

/** The closest pair by the definition: every pair, measured. Used to pick an arrangement. */
function bruteForcePair(points: readonly Point[]): Pair | null {
  let best: Pair | null = null;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const squared = squaredDistance(pointOf(points, i), pointOf(points, j));
      if (best === null || squared < best.squared) best = { a: i, b: j, squared };
    }
  }
  return best;
}

/** The nearer of two candidate pairs; either may be missing, when a call had no pair to offer. */
function closer(x: Pair | null, y: Pair | null): Pair | null {
  if (y === null) return x;
  if (x === null) return y;
  return y.squared < x.squared ? y : x;
}

/** The x the top-level split happens at: the x of the middle point once they are sorted by x. */
function dividingX(points: readonly Point[]): number {
  const xs = points.map((p) => p.x).sort((a, b) => a - b);
  return xs[xs.length >> 1] ?? 0;
}

/**
 * True when there is one closest pair, not several, and it has one point either side of the
 * top-level dividing line — the case the whole algorithm exists for, and the one a page that
 * never reaches it fails to show. A set whose answer sits inside one half proves nothing that
 * a recursive call could not.
 *
 * The uniqueness is not fussiness. With two pairs at the same smallest distance, one of them
 * crossing the line and one not, which the page ends up reporting depends on the order it
 * happens to measure them in, and the closing narration would then be true of the answer this
 * method found but not of the answer the definition names.
 */
export function answerCrossesDivide(points: readonly Point[]): boolean {
  const best = bruteForcePair(points);
  if (!best) return false;
  let ties = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (squaredDistance(pointOf(points, i), pointOf(points, j)) === best.squared) ties += 1;
    }
  }
  if (ties !== 1) return false;
  const line = dividingX(points);
  const left = pointOf(points, best.a).x < line;
  const right = pointOf(points, best.b).x < line;
  return left !== right;
}

export function closestPairPoints(input: SpatialInput): Point[] {
  const count = clampCount(input.points, SIZE.min, SIZE.max);
  return generalPositionPoints(input.arrangement, count, PLANE);
}

/**
 * Picks the arrangement rather than the seed: the generator searches for a point set whose
 * answer crosses the dividing line and hands back the number that produced it, so the panel
 * shows a real, reproducible arrangement and a reader who types another one gets whatever
 * that one happens to be.
 */
export function generateClosestPairInput(seed: number): SpatialInput {
  const count = SIZE.min + (Math.abs(seed) % (SIZE.max - SIZE.min + 1));
  for (const arrangement of arrangementCandidates(seed, 400)) {
    const points = generalPositionPoints(arrangement, count, PLANE);
    if (points.length === count && answerCrossesDivide(points))
      return { points: count, arrangement };
  }
  return { points: count, arrangement: 1 };
}

export const closestPair = defineAlgorithm({
  id: 'closest-pair',
  name: 'Closest pair of points',
  category: 'geometry',
  structure: 'composite',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log² n)', worst: 'O(n log² n)' },
    space: 'O(n)',
  },
  tags: ['geometry', 'divide-and-conquer', 'recursion', 'sorting', 'nearest-neighbour'],
  source: { ts: source },
  inputSchema: spatialSchema(SIZE),
  generateInput: (seed) => generateClosestPairInput(seed),
  run(input: SpatialInput) {
    const points = closestPairPoints(input);
    const n = points.length;
    const span = PLANE;
    const cells: CellValue[][] = Array.from({ length: span }, () =>
      Array.from({ length: span }, (): CellValue => null),
    );
    points.forEach((p, i) => {
      const [row, col] = cellOf(p, span);
      const line = cells[row];
      if (line) line[col] = labelFor(i);
    });
    const t = CompositeTracer.of(
      [
        {
          name: MAP,
          kind: 'grid',
          title: 'the plane',
          state: gridFromCells(cells, {
            rowLabels: planeRowLabels(span),
            colLabels: planeColLabels(span),
          }),
        },
        { name: CALLS, kind: 'tree', title: 'the recursion', state: createTreeSnapshot() },
      ],
      { weights: [3, 2] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const c = (event: EventMap['tree']): PanelEvent => ({ name: CALLS, kind: 'tree', event });

    /** The five colour groups on the map, painted back to front in one step. */
    let slab: CellRef[] = [];
    let strip: CellRef[] = [];
    let divide: CellRef[] = [];
    let winner: CellRef[] = [];
    let measured: CellRef[] = [];
    const paint = (): PanelEvent[] => [
      g({ type: 'highlightCell', cells: slab, style: 'active' }),
      g({ type: 'highlightCell', cells: strip, style: 'path' }),
      g({ type: 'highlightCell', cells: divide, style: 'swap' }),
      g({ type: 'highlightCell', cells: winner, style: 'found' }),
      g({ type: 'highlightCell', cells: measured, style: 'compare' }),
    ];
    const column = (x: number): CellRef[] =>
      x < 0 || x >= span ? [] : rectCells({ x0: x, x1: x, y0: 0, y1: span - 1 }, span);
    const band = (x0: number, x1: number): CellRef[] =>
      rectCells({ x0: Math.max(0, x0), x1: Math.min(span - 1, x1), y0: 0, y1: span - 1 }, span);
    const name = (i: number): string => labelFor(i);

    if (n < 2) {
      t.line(1).say('Fewer than two points have no pair to be closest.').note('too few');
      return t.finish();
    }

    const order = points
      .map((_, i) => i)
      .sort((a, b) => pointOf(points, a).x - pointOf(points, b).x);
    const at = (k: number): number => order[k] ?? 0;
    const xOf = (k: number): number => pointOf(points, at(k)).x;

    const everyPairCount = (n * (n - 1)) / 2;
    let pairs = 0;
    let found: Pair | null = null;

    t.line(1)
      .say(
        `${plural(n, 'point')} in the plane. The closest two are somewhere among the ` +
          `${plural(everyPairCount, 'pair')} they make; checking all of them is the obvious ` +
          'method and the one this page is measured against.',
      )
      .panels(...paint());
    t.line(2)
      .say(
        'Sort them by x once, at the start. Every recursive call then works on a run of that ' +
          `one order — ${order.map(name).join(', ')} — and never sorts by x again.`,
      )
      .panels(...paint());

    /** Measures one pair, counts it, and keeps the closest seen anywhere so far. */
    const measure = (line: number, a: number, b: number, why: string): number => {
      pairs += 1;
      const squared = squaredDistance(pointOf(points, a), pointOf(points, b));
      measured = [cellOf(pointOf(points, a), span), cellOf(pointOf(points, b), span)];
      const improved = found === null || squared < found.squared;
      if (improved) {
        found = { a, b, squared };
        winner = [...measured];
      }
      t.line(line)
        .say(
          `${why} ${name(a)}–${name(b)} is ${showDistance(squared)} apart. ` +
            `${improved ? 'That is the closest pair so far.' : `The best is still ${showDistance(found?.squared ?? squared)}.`} ` +
            `${plural(pairs, 'pair')} measured, against ${everyPairCount} for the every-pair scan.`,
        )
        .panels(...paint());
      return squared;
    };

    let nodeCount = 0;
    /**
     * The closest pair among `order[lo..hi)`, with the call drawn as a node of the recursion
     * tree and its span of the plane drawn as a slab of columns.
     */
    const recurse = (
      lo: number,
      hi: number,
      parent: string | null,
      side: 'left' | 'right',
      depth: number,
    ): Pair | null => {
      const id = `c${nodeCount++}`;
      const size = hi - lo;
      const attach: PanelEvent[] =
        parent === null
          ? [c({ type: 'setRoot', id })]
          : [c({ type: 'setChild', parent, side, child: id })];
      slab = band(xOf(lo), xOf(hi - 1));
      strip = [];
      divide = [];
      t.line(size <= 3 ? 7 : 6).say(
        `A call on ${plural(size, 'point')}: ${order.slice(lo, hi).map(name).join(', ')}, ` +
          `the columns x ${xOf(lo)} to ${xOf(hi - 1)}.`,
      );
      // The run divides into three stretches the reader can be lost inside — the left half's
      // whole recursion, the right half's, and the strip that joins them — so only the two
      // calls the top level makes are named, not every call the recursion makes.
      if (depth === 1) t.phase(`${side} half`);
      t.panels(
        c({ type: 'createNode', id, value: size }),
        ...attach,
        c({ type: 'highlightNode', ids: [id], style: 'active' }),
        ...paint(),
      );

      let best: Pair | null = null;

      if (size <= 3) {
        for (let i = lo; i < hi; i++) {
          for (let j = i + 1; j < hi; j++) {
            const squared = measure(7, at(i), at(j), 'Small enough to check by hand:');
            best = closer(best, { a: at(i), b: at(j), squared });
          }
        }
      } else {
        const mid = lo + (size >> 1);
        const lineX = xOf(mid);
        divide = column(lineX);
        t.line(9)
          .say(
            `Split at x = ${lineX}. ${plural(mid - lo, 'point')} lie left of that line and ` +
              `${plural(hi - mid, 'point')} on it or right of it.`,
          )
          .panels(...paint());
        best = closer(best, recurse(lo, mid, id, 'left', depth + 1));
        best = closer(best, recurse(mid, hi, id, 'right', depth + 1));

        slab = band(xOf(lo), xOf(hi - 1));
        divide = column(lineX);
        strip = [];
        const beforeStrip: Pair | null = best;
        const d = Math.sqrt(beforeStrip?.squared ?? 0);
        t.line(12)
          .say(
            `Both halves are done. The closer of the two answers is ` +
              `${name(beforeStrip?.a ?? 0)}–${name(beforeStrip?.b ?? 0)} at ` +
              `${showDistance(beforeStrip?.squared ?? 0)}, so call that d. Only a pair with one ` +
              'point in each half can still beat it.',
          )
          .panels(c({ type: 'highlightNode', ids: [id], style: 'active' }), ...paint());

        const inStrip = order
          .slice(lo, hi)
          .filter((index) => Math.abs(pointOf(points, index).x - lineX) < d)
          .sort((a, b) => pointOf(points, a).y - pointOf(points, b).y);
        strip = band(Math.ceil(lineX - d + 1e-9), Math.floor(lineX + d - 1e-9));
        t.line(14).say(
          `Such a pair is within d = ${d.toFixed(2)} of the line in x, so both its points are ` +
            `in the strip x ${(lineX - d).toFixed(2)} to ${(lineX + d).toFixed(2)}. That is ` +
            `${plural(inStrip.length, 'point')}: ${inStrip.map(name).join(', ') || 'none'}. ` +
            'Sorted by y, because that is the direction the strip is long in.',
        );
        if (depth === 0) t.phase('strip');
        t.panels(...paint());

        let stripWon = false;
        // Every point has a distinct x and `order` is sorted by x, so this is exactly membership
        // of the left half: the one point at x === lineX is `order[mid]`, which the split
        // narrates as on the line or right of it.
        const leftOfLine = (index: number): boolean => pointOf(points, index).x < lineX;
        for (let i = 0; i < inStrip.length; i++) {
          for (let j = i + 1; j < inStrip.length; j++) {
            const a = inStrip[i] ?? 0;
            const b = inStrip[j] ?? 0;
            if (pointOf(points, b).y - pointOf(points, a).y >= d) break;
            // The strip is filtered out of both halves and the scan tests only the y gap, so a
            // pair from one half is measured too; it cannot win, but nothing here skips it.
            const sameHalf = leftOfLine(a) === leftOfLine(b);
            const squared = measure(
              18,
              a,
              b,
              sameHalf
                ? 'Both in the same half, so it cannot beat d, but the strip scan only looks ' +
                    'at the y gap:'
                : 'One point in each half, and close enough in y to be worth measuring:',
            );
            if (squared < (best?.squared ?? Infinity)) stripWon = true;
            best = closer(best, { a, b, squared });
          }
        }
        measured = [];
        t.line(19)
          .say(
            stripWon
              ? `The strip won: ${name(best?.a ?? 0)}–${name(best?.b ?? 0)} at ` +
                  `${showDistance(best?.squared ?? 0)} beats what either half found on its own. ` +
                  'This is the case the whole algorithm is built for.'
              : `The strip found nothing closer than d, so this call returns the same pair its ` +
                  `halves did: ${name(best?.a ?? 0)}–${name(best?.b ?? 0)} at ` +
                  `${showDistance(best?.squared ?? 0)}.`,
          )
          .panels(...paint());
      }

      const answer: Pair | null = best;
      strip = [];
      divide = [];
      t.line(size <= 3 ? 7 : 19)
        .say(
          answer === null
            ? 'A single point makes no pair, so this call returns nothing.'
            : `This call returns ${name(answer.a)}–${name(answer.b)} at ` +
                `${showDistance(answer.squared)}.`,
        )
        .panels(
          c({ type: 'visit', id }),
          c({ type: 'highlightNode', ids: [], style: 'active' }),
          // Only the calls that split: four labels side by side on the bottom row run into
          // each other on a narrow screen, and each base case says its answer in the narration.
          ...(answer === null || size <= 3
            ? []
            : [c({ type: 'setNodeMeta', id, key: 'd', value: showDistance(answer.squared) })]),
          ...paint(),
        );
      return answer;
    };

    const answer = recurse(0, n, null, 'left', 0);
    slab = [];
    strip = [];
    divide = [];
    measured = [];
    // Read off the answer this run produced rather than from a second opinion: the top-level
    // line is the x of the middle point, and the two ends of the pair are either side of it.
    const topLine = xOf(n >> 1);
    const crossed =
      answer !== null &&
      pointOf(points, answer.a).x < topLine !== pointOf(points, answer.b).x < topLine;
    t.line(3)
      .say(
        `The closest pair is ${name(answer?.a ?? 0)}–${name(answer?.b ?? 0)}, ` +
          `${showDistance(answer?.squared ?? 0)} apart. It took ${plural(pairs, 'measurement')} ` +
          `where checking every pair takes ${everyPairCount}. ` +
          (crossed
            ? 'The winning pair straddles the top-level dividing line, so it was the strip that ' +
              'found it: neither half ever held both of its points.'
            : 'This time the winning pair sits inside one half, so a recursive call had already ' +
              'found it and the top strip only confirmed it.'),
      )
      .panels(...paint());
    t.auxiliary('cost', 'map', {
      measured: pairs,
      'every pair': everyPairCount,
      closest: `${name(answer?.a ?? 0)}–${name(answer?.b ?? 0)}`,
      gap: showDistance(answer?.squared ?? 0),
    });
    return t.finish();
  },
});
