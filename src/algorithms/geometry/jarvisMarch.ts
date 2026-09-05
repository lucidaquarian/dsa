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

const source = `function jarvisMarch(points: Point[]): Point[] {
  const start = lowest(points);                 // lowest y, then leftmost
  const hull: Point[] = [];
  let p = start;
  do {
    hull.push(p);                               // p is certainly a corner
    let q = anyOther(points, p);                // a first guess, to be beaten
    for (const r of points) {
      const turn = cross(p, q, r);
      if (turn < 0 || (turn === 0 && farther(p, r, q))) q = r;
    }
    p = q;                                      // nothing lies right of p -> q
  } while (p !== start);
  return hull;
}
`;

function squaredDistance(a: Point, b: Point): number {
  return (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
}

export const jarvisMarch = defineAlgorithm({
  id: 'jarvis-march',
  name: "Jarvis's march",
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n)', average: 'O(n·h)', worst: 'O(n²)' },
    space: 'O(h)',
  },
  tags: ['geometry', 'convex-hull', 'gift-wrapping', 'output-sensitive', 'cross-product'],
  source: { ts: source },
  inputSchema: hullSchema,
  generateInput: (seed) => generateHullInput(seed),
  run(input: HullInput) {
    const points = hullPoints(input);
    const t = GraphTracer.fromSpec(pointSpec(points));
    if (points.length < 3) return t.finish();

    const start = lowestIndex(points);
    const hull: number[] = [];
    const hullEdges: string[] = [];
    let candidates = 0;
    let corners = 0;
    let tests = 0;
    const report = () => {
      t.auxiliary(
        'hull',
        'array',
        hull.map((i) => labelFor(i)),
      );
      t.auxiliary('cost', 'map', { corners: hull.length, 'turn tests': tests });
    };

    t.line(1).say(
      `${plural(points.length, 'point')}, and no sorting at all. Jarvis's march wraps the set the ` +
        `way a hand wraps a parcel: hold the string at a known corner and swing it round until ` +
        `it catches on the next one.`,
    );
    points.forEach((p, i) => {
      t.setNodeMeta(idFor(i), 'at', coordLabel(p));
    });

    t.line(2)
      .say(
        `${labelFor(start)} is the lowest point, so it is a corner. The wrap starts and finishes ` +
          `there.`,
      )
      .pointer('start', idFor(start));
    report();

    let p = start;
    for (let guard = 0; guard <= points.length; guard++) {
      hull.push(p);
      corners++;
      t.line(6)
        .say(`${labelFor(p)} is on the hull. Wrap from ${labelFor(p)} to find the next corner.`)
        .highlightNode(
          hull.map((i) => idFor(i)),
          'path',
        );
      report();

      let q = points.findIndex((_, i) => i !== p);
      let candidateEdge = `c${candidates++}`;
      t.line(7)
        .say(`Guess ${labelFor(q)}. Anything right of ${labelFor(p)}→${labelFor(q)} beats it.`)
        .addEdge(candidateEdge, idFor(p), idFor(q));

      for (let r = 0; r < points.length; r++) {
        if (r === p || r === q) continue;
        const turn = cross(pointAt(points, p), pointAt(points, q), pointAt(points, r));
        const farther =
          squaredDistance(pointAt(points, p), pointAt(points, r)) >
          squaredDistance(pointAt(points, p), pointAt(points, q));
        const better = turn < 0 || (turn === 0 && farther);
        tests++;
        t.line(9)
          .say(
            `cross(${labelFor(p)}, ${labelFor(q)}, ${labelFor(r)}) = ${signed(turn)}. ${
              turn < 0
                ? `Negative: ${labelFor(r)} is right of ${labelFor(p)}→${labelFor(q)}, so ` +
                  `the guess was not far enough round.`
                : turn === 0
                  ? `Zero: ${labelFor(r)} is on the ray ${labelFor(p)}→${labelFor(q)}, so ` +
                    `only the farther of the two can be a corner.`
                  : `Positive: ${labelFor(r)} is left of ${labelFor(p)}→${labelFor(q)}, ` +
                    `which is where hull points are meant to be.`
            }`,
          )
          .highlightNode([idFor(r)], 'compare');
        if (!better) continue;
        q = r;
        t.line(10)
          .say(`${labelFor(r)} takes over as the guess.`)
          .removeEdge(candidateEdge);
        candidateEdge = `c${candidates++}`;
        t.addEdge(candidateEdge, idFor(p), idFor(q));
      }

      t.line(12)
        .say(
          `Every point is left of ${labelFor(p)}→${labelFor(q)}, so ${labelFor(q)} is the next ` +
            `corner. Finding it cost one sweep of the whole set.`,
        )
        .removeEdge(candidateEdge);
      const id = `h${hullEdges.length}`;
      hullEdges.push(id);
      t.addEdge(id, idFor(p), idFor(q));
      t.highlightEdge(hullEdges, 'path');
      p = q;
      report();
      if (p === start) break;
    }

    t.line(13).say(`The wrap is back at ${labelFor(start)}, so the ring is closed.`);
    t.highlightNode([], 'compare');
    const inside = points.map((_, i) => i).filter((i) => !hull.includes(i));
    t.line(14)
      .say(
        `${plural(corners, 'corner')} found, one sweep of ${plural(points.length, 'point')} each, ` +
          `so ${plural(tests, 'turn test')} in all. That is the difference: this cost grows with ` +
          `the hull, not just with the input, so it beats a sort when the hull is tiny and loses ` +
          `badly when every point is a corner. Collinear points lose to the farther point on the ` +
          `same ray, so the hull carries corners only.`,
      )
      .highlightNode(
        inside.map((i) => idFor(i)),
        'muted',
      );
    report();
    return t.finish();
  },
});
