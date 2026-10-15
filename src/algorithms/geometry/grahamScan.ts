import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  coordLabel,
  cross,
  generateHullInput,
  hullPoints,
  hullSchema,
  idFor,
  labelFor,
  lowestIndex,
  pointAt,
  pointSpec,
  signed,
  type HullInput,
  type Point,
} from './points';

const source = `function grahamScan(points: Point[]): Point[] {
  const p0 = lowest(points);                    // lowest y, then leftmost: on the hull
  const rest = points.filter((p) => p !== p0);
  rest.sort(byAngleAround(p0));                 // ties: the nearer to p0 first
  const hull: Point[] = [p0];
  for (const p of rest) {
    while (hull.length > 1 &&
           cross(hull.at(-2), hull.at(-1), p) <= 0)
      hull.pop();                               // not a left turn: the top is no corner
    hull.push(p);
  }
  return hull;                                  // anticlockwise, starting at p0
}
`;

function squaredDistance(a: Point, b: Point): number {
  return (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
}

export const grahamScan = defineAlgorithm({
  id: 'graham-scan',
  name: "Graham's scan",
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)' },
    space: 'O(n)',
  },
  tags: ['geometry', 'convex-hull', 'sorting', 'stack', 'cross-product'],
  source: { ts: source },
  inputSchema: hullSchema,
  generateInput: (seed) => generateHullInput(seed),
  run(input: HullInput) {
    const points = hullPoints(input);
    const t = GraphTracer.fromSpec(pointSpec(points));
    if (points.length < 3) return t.finish();

    const pivot = lowestIndex(points);
    const origin = pointAt(points, pivot);
    const stack: number[] = [pivot];
    const edges: string[] = [];
    let edgeCount = 0;
    const shown = () => stack.map((i) => labelFor(i));
    const report = () => {
      t.auxiliary('stack', 'stack', shown());
    };

    t.line(1).say(
      `${plural(points.length, 'point')}, and the convex hull is the smallest ring of them that ` +
        `encloses the rest — the shape an elastic band would take round a board of pins.`,
    );
    points.forEach((p, i) => {
      t.setNodeMeta(idFor(i), 'at', coordLabel(p));
    });

    t.line(2)
      .say(
        `${labelFor(pivot)} is the lowest point, and the leftmost of those tied for lowest. ` +
          `Nothing lies below it, so it is certainly a corner of the hull: that is the one point ` +
          `the scan never has to argue about.`,
      )
      .pointer('pivot', idFor(pivot));

    // Sorted by the angle each point makes with the pivot, using the same cross product the scan
    // itself uses: no angles are ever computed, and none has to be. Ties — points on one ray out
    // of the pivot — go nearest first, which lets the turn test discard the near ones for free.
    const order = points
      .map((_, i) => i)
      .filter((i) => i !== pivot)
      .sort((i, j) => {
        const side = cross(origin, pointAt(points, i), pointAt(points, j));
        if (side !== 0) return side > 0 ? -1 : 1;
        return (
          squaredDistance(origin, pointAt(points, i)) - squaredDistance(origin, pointAt(points, j))
        );
      });

    t.line(4)
      .say(
        `Sweeping a ray anticlockwise from ${labelFor(pivot)} meets them in the order ` +
          `${order.map((i) => labelFor(i)).join(', ')}. The comparison is a cross product, not ` +
          `an angle: no arctangent is computed anywhere in this algorithm.`,
      )
      .auxiliary('stack', 'stack', shown());

    for (const idx of order) {
      const candidate = pointAt(points, idx);
      t.line(6)
        .say(`${labelFor(idx)} is next in that order. Does it keep the chain turning left?`)
        .highlightNode([idFor(idx)], 'active');

      for (;;) {
        if (stack.length < 2) break;
        const top = stack[stack.length - 1] ?? pivot;
        const below = stack[stack.length - 2] ?? pivot;
        const turn = cross(pointAt(points, below), pointAt(points, top), candidate);
        t.line(8)
          .say(
            `${labelFor(below)} → ${labelFor(top)} → ${labelFor(idx)} has cross product ` +
              `${signed(turn)}. ${
                turn > 0
                  ? `Positive, a left turn, so ${labelFor(top)} survives.`
                  : turn === 0
                    ? `Zero: the three are on one line, so ${labelFor(top)} is a point along an ` +
                      `edge and not a corner of it.`
                    : `Negative, a right turn, so the chain doubles back at ${labelFor(top)}.`
              }`,
          )
          .highlightNode([idFor(below), idFor(top)], 'compare');
        if (turn > 0) break;
        stack.pop();
        const dropped = edges.pop();
        if (dropped === undefined) break;
        t.line(9)
          .say(
            `Pop ${labelFor(top)}: the chain can run straight from ${labelFor(below)} to ` +
              `${labelFor(idx)} without it, so it is no corner of the hull, and nothing can ` +
              `put it back.`,
          )
          .removeEdge(dropped);
        report();
      }

      const attach = stack[stack.length - 1] ?? pivot;
      const id = `h${edgeCount++}`;
      edges.push(id);
      stack.push(idx);
      t.line(10)
        .say(`Push ${labelFor(idx)}. The chain now runs ${shown().join(' → ')}.`)
        .addEdge(id, idFor(attach), idFor(idx));
      report();
    }

    t.highlightNode([], 'compare');
    t.highlightNode([], 'active');
    const last = stack[stack.length - 1] ?? pivot;
    const closing = `h${edgeCount++}`;
    edges.push(closing);
    t.line(12)
      .say(`Close the ring from ${labelFor(last)} back to ${labelFor(pivot)}.`)
      .addEdge(closing, idFor(last), idFor(pivot));
    t.highlightEdge(edges, 'path');
    t.highlightNode(
      stack.map((i) => idFor(i)),
      'path',
    );

    // Exactly the points the pops dropped, and the turn test rules each of them out as a corner
    // without saying where it sits: a point along an edge is on the ring, not inside it.
    const leftOut = points.map((_, i) => i).filter((i) => !stack.includes(i));
    t.line(12)
      .say(
        `${plural(stack.length, 'corner')}, and ${plural(leftOut.length, 'point')} left out — ` +
          `inside the ring or along one of its edges. Every point was pushed once and popped at ` +
          `most once, so the scan itself is linear; the sort is what makes the whole thing ` +
          `n log n. Collinear points are dropped here — the turn test rejects a cross product ` +
          `of zero — so the hull carries corners only.`,
      )
      .highlightNode(
        leftOut.map((i) => idFor(i)),
        'muted',
      );
    report();
    return t.finish();
  },
});
