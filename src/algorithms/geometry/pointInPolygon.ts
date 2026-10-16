import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  GRID,
  coordLabel,
  generatePolygonInput,
  idFor,
  labelFor,
  pointAt,
  pointSpec,
  polygonOf,
  polygonSchema,
  unitPos,
  type PolygonInput,
} from './points';

const source = `function inside(poly: Point[], q: Point): boolean {
  let crossings = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a.y > q.y) !== (b.y > q.y)) {          // the edge spans the ray's height
      const t = (q.y - a.y) / (b.y - a.y);
      const x = a.x + t * (b.x - a.x);          // where the edge meets the ray
      if (x > q.x) crossings++;                 // count it only to the right of q
    }
  }
  return crossings % 2 === 1;                   // odd means inside
}
`;

/** Two decimals is enough: the ray's height is an integer, so the meeting point is a half or so. */
function short(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export const pointInPolygon = defineAlgorithm({
  id: 'point-in-polygon',
  name: 'Point in polygon',
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(n)', average: 'O(n)', worst: 'O(n)' },
    space: 'O(1)',
  },
  tags: ['geometry', 'ray-casting', 'parity', 'containment'],
  source: { ts: source },
  inputSchema: polygonSchema,
  generateInput: (seed) => generatePolygonInput(seed),
  run(input: PolygonInput) {
    const { vertices, queries } = polygonOf(input);
    const n = vertices.length;
    const boundary = vertices.map((_, i) => [i, (i + 1) % n] as const);
    const t = GraphTracer.fromSpec(pointSpec(vertices, boundary));

    const inside: string[] = [];
    const outside: string[] = [];
    const tally = (crossings: number) => {
      t.auxiliary('tally', 'map', {
        crossings,
        in: inside.length,
        out: outside.length,
      });
    };

    t.line(1).say(
      `A polygon of ${plural(n, 'corner')}, drawn as the ring ` +
        `${vertices.map((_, i) => labelFor(i)).join(' → ')}. It is not convex, so "inside" ` +
        `cannot be settled by testing the point against each edge in turn.`,
    );
    vertices.forEach((v, i) => {
      t.setNodeMeta(idFor(i), 'at', coordLabel(v));
    });
    tally(0);

    queries.forEach((q, index) => {
      const qid = `q${index}`;
      const endId = `end${index}`;
      t.line(1)
        .say(`${qid} sits at (${q.x}, ${q.y}). Is it inside the ring or outside it?`)
        .addNode(qid, qid, unitPos(q));
      t.setNodeMeta(qid, 'at', coordLabel(q));
      t.line(2)
        .say(
          `Shoot a ray from ${qid} straight to the right, past everything. Each time it crosses ` +
            `the boundary it passes from inside to outside or back, so the number of crossings ` +
            `decides the answer on its own.`,
        )
        .addNode(endId, 'ray', unitPos({ x: GRID, y: q.y }));
      t.addEdge(`ray${index}`, qid, endId);
      t.highlightEdge([`ray${index}`], 'active');

      let crossings = 0;
      let explained = false;
      const counted: string[] = [];
      for (let i = 0; i < n; i++) {
        const a = pointAt(vertices, i);
        const b = pointAt(vertices, (i + 1) % n);
        const [la, lb] = [labelFor(i), labelFor((i + 1) % n)];
        const edgeId = `e${i}`;
        const above = a.y > q.y;
        const spans = above !== b.y > q.y;
        // The lopsided test earns an explanation the first time a corner lands on the ray, and
        // nothing after that: repeating it once per edge buries the run it is meant to explain.
        const explain = !explained && (a.y === q.y || b.y === q.y);
        if (explain) explained = true;
        t.line(5)
          .say(
            `Edge ${la}${lb} runs from y = ${a.y} to y = ${b.y}. ${
              spans
                ? `Exactly one end is strictly above y = ${q.y}, so it spans the ray.`
                : `${above ? 'Both ends are' : 'Neither end is'} strictly above y = ${q.y}, so ` +
                  `it cannot cross the ray.`
            }${
              explain
                ? ` A corner sits exactly on the ray, and the height test is deliberately ` +
                  `lopsided — strictly above on one side, at or below on the other — so an edge ` +
                  `notices the corner only when its other end climbs above the ray. A corner the ` +
                  `boundary passes straight through is counted once; a corner where the boundary ` +
                  `turns back upwards is counted twice, and one where it turns back downwards is ` +
                  `not counted at all. Two and zero are both even, so only a genuine crossing ` +
                  `shifts the parity.`
                : ''
            }`,
          )
          .highlightEdge([edgeId], 'compare');
        if (!spans) continue;
        const where = a.x + ((q.y - a.y) / (b.y - a.y)) * (b.x - a.x);
        // The step carries its sentence and nothing else, so it re-states the comparison the
        // edge is already under rather than emitting a note: a note here would be one marker per
        // spanning edge — six of them on the chevron and the arrowhead, reading 'BC at x=8 | CD
        // at x=4 | BC at x=8 | ...' under the slider — which is a step marker repeated, not a
        // phase, and the sentence above already says where the edge meets the ray.
        t.line(7)
          .say(`${la}${lb} meets the ray at x = ${short(where)}.`)
          .highlightEdge([edgeId], 'compare');
        if (where > q.x) {
          crossings++;
          counted.push(edgeId);
        }
        t.line(8)
          .say(
            where > q.x
              ? `That is to the right of ${qid}, so it counts. ` +
                  `${plural(crossings, 'crossing')} so far.`
              : `That is to the left of ${qid}, behind the ray, so it does not count.`,
          )
          .highlightEdge(counted, 'swap');
        tally(crossings);
      }

      const isInside = crossings % 2 === 1;
      if (isInside) inside.push(qid);
      else outside.push(qid);
      t.line(11)
        .say(
          `${plural(crossings, 'crossing')} in total — ${isInside ? 'odd' : 'even'}, so ${qid} is ` +
            `${isInside ? 'inside' : 'outside'}. ${
              isInside
                ? 'Every crossing swaps the answer, and the ray starts outside, so an odd count ends inside.'
                : 'The ray ends where it started, outside, so it must have come back out of everything it went into.'
            }`,
        )
        .highlightNode(inside, 'found');
      t.highlightNode(outside, 'muted');
      tally(crossings);
      t.removeNode(endId);
      t.highlightEdge([], 'compare');
      t.highlightEdge([], 'swap');
    });

    t.line(11)
      .say(
        `${plural(inside.length, 'point')} inside and ${plural(outside.length, 'point')} outside, ` +
          `each decided by one pass over the ${plural(n, 'edge')}. No sorting, no preprocessing: ` +
          `the whole rule is parity, and the only thing that needs care is a corner that lands ` +
          `exactly on the ray.`,
      )
      .highlightNode(inside, 'found');
    tally(0);
    return t.finish();
  },
});
