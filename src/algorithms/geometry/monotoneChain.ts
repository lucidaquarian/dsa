import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import type { HighlightStyle } from '@/engine/trace';
import {
  coordLabel,
  cross,
  generateHullInput,
  hullPoints,
  hullSchema,
  idFor,
  labelFor,
  pointAt,
  pointSpec,
  signed,
  type HullInput,
} from './points';

const source = `function monotoneChain(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const lower: Point[] = [];
  for (const q of p) {
    while (lower.length > 1 && cross(lower.at(-2), lower.at(-1), q) <= 0)
      lower.pop();                              // not a left turn: the top is no corner
    lower.push(q);
  }
  const upper: Point[] = [];
  for (const q of [...p].reverse()) {           // the same sweep, right to left
    while (upper.length > 1 && cross(upper.at(-2), upper.at(-1), q) <= 0)
      upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
`;

interface PassLines {
  step: number;
  test: number;
  pop: number;
  push: number;
}

const LOWER: PassLines = { step: 4, test: 5, pop: 6, push: 7 };
const UPPER: PassLines = { step: 10, test: 11, pop: 12, push: 13 };

export const monotoneChain = defineAlgorithm({
  id: 'monotone-chain',
  name: "Andrew's monotone chain",
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['geometry', 'convex-hull', 'sorting', 'cross-product', 'incremental'],
  source: { ts: source },
  inputSchema: hullSchema,
  generateInput: (seed) => generateHullInput(seed),
  run(input: HullInput) {
    const points = hullPoints(input);
    const t = GraphTracer.fromSpec(pointSpec(points));
    if (points.length < 3) return t.finish();

    const chain: number[] = [];
    const report = () => {
      t.auxiliary(
        'chain',
        'array',
        chain.map((i) => labelFor(i)),
      );
    };

    t.line(1).say(
      `${plural(points.length, 'point')} again, and the same hull as Graham's scan finds — but ` +
        `sorted by x rather than by angle, and built as two halves that are later joined.`,
    );
    points.forEach((p, i) => {
      t.setNodeMeta(idFor(i), 'at', coordLabel(p));
    });

    // Sorting by x, ties by y, is a comparison of two integers: no pivot to pick, no angles to
    // compare, and the same order serves both halves — the upper one just reads it backwards.
    const byX = points
      .map((_, i) => i)
      .sort((i, j) => {
        const a = pointAt(points, i);
        const b = pointAt(points, j);
        return a.x - b.x || a.y - b.y;
      });

    t.line(2)
      .say(
        `Left to right, the points are ${byX.map((i) => labelFor(i)).join(', ')}. Everything ` +
          `below rests on that one ordering.`,
      )
      .auxiliary('chain', 'array', []);

    /**
     * One half of the hull. The turn test and the popping are identical in both; only the
     * direction of the sweep differs, which is exactly the claim the page is making.
     */
    const buildHalf = (
      sequence: readonly number[],
      lines: PassLines,
      prefix: string,
      style: HighlightStyle,
      half: string,
    ): number[] => {
      chain.length = 0;
      const chainEdges: string[] = [];
      let count = 0;
      // The two sweeps are the whole shape of this algorithm, and the halves are the only thing
      // in the run the scrubber could name: the first candidate of each opens a half, and every
      // candidate after it is a step inside the one already named.
      let opening = true;
      for (const idx of sequence) {
        const candidate = pointAt(points, idx);
        t.line(lines.step).say(`${labelFor(idx)} joins the ${half} hull.`);
        if (opening) t.phase(`${half} hull`);
        opening = false;
        t.highlightNode([idFor(idx)], 'active');

        for (;;) {
          if (chain.length < 2) break;
          const top = chain[chain.length - 1] ?? idx;
          const below = chain[chain.length - 2] ?? idx;
          const turn = cross(pointAt(points, below), pointAt(points, top), candidate);
          t.line(lines.test)
            .say(
              `${labelFor(below)} → ${labelFor(top)} → ${labelFor(idx)} has cross product ` +
                `${signed(turn)}. ${
                  turn > 0
                    ? `A left turn, so ${labelFor(top)} stays.`
                    : turn === 0
                      ? `Zero, so ${labelFor(top)} sits on the straight line between the other ` +
                        `two and is not a corner.`
                      : `A right turn, so ${labelFor(top)} bulges the wrong way.`
                }`,
            )
            .highlightNode([idFor(below), idFor(top)], 'compare');
          if (turn > 0) break;
          chain.pop();
          const dropped = chainEdges.pop();
          if (dropped === undefined) break;
          t.line(lines.pop)
            .say(`Pop ${labelFor(top)}.`)
            .removeEdge(dropped);
          report();
        }

        const attach = chain[chain.length - 1];
        chain.push(idx);
        if (attach === undefined) {
          t.line(lines.push).say(`${labelFor(idx)} starts the ${half} hull.`);
          report();
        } else {
          const id = `${prefix}${count++}`;
          chainEdges.push(id);
          t.line(lines.push)
            .say(
              `Push ${labelFor(idx)}: the ${half} hull is ${chain.map((i) => labelFor(i)).join(' → ')}.`,
            )
            .addEdge(id, idFor(attach), idFor(idx));
          report();
        }
      }
      t.highlightEdge(chainEdges, style);
      return [...chain];
    };

    const lower = buildHalf(byX, LOWER, 'l', 'path', 'lower');
    t.line(9)
      .say(
        `That is the lower hull: ${lower.map((i) => labelFor(i)).join(' → ')}, every corner ` +
          `along the underside. Now the same sweep in reverse picks up the top.`,
      )
      .highlightNode([], 'compare');
    const upper = buildHalf([...byX].reverse(), UPPER, 'u', 'visited', 'upper');

    const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
    const inside = points.map((_, i) => i).filter((i) => !hull.includes(i));
    t.highlightNode([], 'compare');
    t.highlightNode([], 'active');
    chain.length = 0;
    chain.push(...hull);
    t.line(15)
      .say(
        `Drop the last point of each half — each is the first point of the other — and the two ` +
          `join into one ring of ${plural(hull.length, 'corner')} with ` +
          `${plural(inside.length, 'point')} inside. Both halves cost one pass over the sorted ` +
          `points, so the sort is again the expensive part. Collinear points are dropped: a ` +
          `cross product of zero pops, the same convention Graham's scan uses.`,
      )
      .highlightNode(
        inside.map((i) => idFor(i)),
        'muted',
      );
    report();
    return t.finish();
  },
});
