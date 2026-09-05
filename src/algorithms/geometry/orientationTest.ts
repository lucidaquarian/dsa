import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  coordLabel,
  cross,
  generateOrientationInput,
  idFor,
  factor,
  labelFor,
  orientationLayout,
  orientationSchema,
  pointAt,
  signed,
  turnOf,
  pointSpec,
  type OrientationInput,
  type Turn,
} from './points';

const source = `function orientation(a: Point, b: Point, c: Point): Turn {
  const abx = b.x - a.x, aby = b.y - a.y;    // the step from a to b
  const acx = c.x - a.x, acy = c.y - a.y;    // the step from a to c
  const cp = abx * acy - aby * acx;          // the cross product
  if (cp > 0) return 'left';                 // c is left of the ray a -> b
  if (cp < 0) return 'right';                // c is right of it
  return 'collinear';                        // c is on the line through a and b
}
`;

/** One colour per answer, and three that no reader could confuse: teal, red, grey. */
const TURN_STYLE = { left: 'path', right: 'swap', collinear: 'muted' } as const;

const TURN_WORD: Record<Turn, string> = {
  left: 'a left turn',
  right: 'a right turn',
  collinear: 'no turn at all',
};

export const orientationTest = defineAlgorithm({
  id: 'orientation-test',
  name: 'Orientation of three points',
  category: 'geometry',
  structure: 'graph',
  complexity: {
    time: { best: 'O(1)', average: 'O(1)', worst: 'O(1)' },
    space: 'O(1)',
  },
  tags: ['geometry', 'cross-product', 'primitive', 'predicate'],
  source: { ts: source },
  inputSchema: orientationSchema,
  generateInput: (seed) => generateOrientationInput(seed),
  run(input: OrientationInput) {
    const { points, triples } = orientationLayout(input);
    const t = GraphTracer.fromSpec(pointSpec(points));
    const counts: Record<Turn, number> = { left: 0, right: 0, collinear: 0 };
    const tally = () => {
      t.auxiliary('turns', 'map', {
        left: counts.left,
        right: counts.right,
        collinear: counts.collinear,
      });
    };

    t.line(1).say(
      `${plural(points.length, 'point')} on an integer grid. Every question the rest of this ` +
        `section asks about them comes down to one: given three of them, does the path a → b → c ` +
        `bend left, bend right, or not bend at all?`,
    );
    points.forEach((p, i) => {
      t.setNodeMeta(idFor(i), 'at', coordLabel(p));
    });
    tally();

    let drawn = 0;
    for (const [i, j, k] of triples) {
      const a = pointAt(points, i);
      const b = pointAt(points, j);
      const c = pointAt(points, k);
      const [na, nb, nc] = [idFor(i), idFor(j), idFor(k)];
      const [la, lb, lc] = [labelFor(i), labelFor(j), labelFor(k)];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const acx = c.x - a.x;
      const acy = c.y - a.y;
      const cp = cross(a, b, c);
      const answer = turnOf(cp);
      const first = `q${drawn}`;
      const second = `r${drawn}`;
      drawn++;

      t.line(1)
        .say(`Take ${la}, ${lb}, ${lc} — in that order, because the order is the question.`)
        .highlightNode([na, nb, nc], 'active');
      t.line(2)
        .say(`The step from ${la} to ${lb} is (${signed(abx)}, ${signed(aby)}).`)
        .addEdge(first, na, nb);
      t.line(3)
        .say(`The step from ${la} to ${lc} is (${signed(acx)}, ${signed(acy)}).`)
        .addEdge(second, na, nc);
      t.line(4)
        .say(
          `Cross them: ${factor(abx)}×${factor(acy)} − ${factor(aby)}×${factor(acx)} = ${signed(cp)}. ` +
            `That number is twice the signed ` +
            `area of the triangle ${la}${lb}${lc}, and only its sign is being asked for.`,
        )
        .highlightEdge([first, second], TURN_STYLE[answer]);
      counts[answer]++;
      t.line(answer === 'left' ? 5 : answer === 'right' ? 6 : 7)
        .say(
          answer === 'collinear'
            ? `Zero: the triangle is flat, so ${lc} lies on the line through ${la} and ${lb}. ` +
                `No amount of care with floating point would rescue this case — the whole reason ` +
                `the coordinates are integers is that zero here means exactly zero.`
            : `${cp > 0 ? 'Positive' : 'Negative'}, so ${la} → ${lb} → ${lc} is ${TURN_WORD[answer]}: ` +
                `${lc} is to the ${answer} of the ray ${la}→${lb}. Swapping ${lb} and ${lc} would ` +
                `flip the sign, never change its size.`,
        )
        .auxiliary('turns', 'map', {
          left: counts.left,
          right: counts.right,
          collinear: counts.collinear,
        });
      t.removeEdge(first);
      t.removeEdge(second);
    }

    t.highlightNode([], 'active');
    t.line(4)
      .say(
        `${plural(triples.length, 'triple')}, ${plural(counts.left, 'left turn')}, ` +
          `${plural(counts.right, 'right turn')}, and ${plural(counts.collinear, 'flat one')}. ` +
          `Three subtractions and two multiplications, no division and no square root: that is ` +
          `the whole primitive, and hulls, sweeps and containment tests are all built from it.`,
      )
      .highlightNode(
        points.map((_, i) => idFor(i)),
        'visited',
      );
    tally();
    return t.finish();
  },
});
