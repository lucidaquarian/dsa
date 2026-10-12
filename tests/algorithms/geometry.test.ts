import { describe, expect, it } from 'vitest';
import { grahamScan } from '@/algorithms/geometry/grahamScan';
import { jarvisMarch } from '@/algorithms/geometry/jarvisMarch';
import { monotoneChain } from '@/algorithms/geometry/monotoneChain';
import { orientationTest } from '@/algorithms/geometry/orientationTest';
import { pointInPolygon } from '@/algorithms/geometry/pointInPolygon';
import {
  ARRANGEMENTS,
  LAYOUTS,
  SHAPES,
  angleSumContains,
  bruteForceHull,
  cross,
  generateHullInput,
  generateOrientationInput,
  generatePolygonInput,
  hullPoints,
  interiorCount,
  labelFor,
  leftmostIndex,
  lowestIndex,
  onBoundary,
  orientationLayout,
  pointAt,
  polygonOf,
  samePoint,
  signed,
  strictlyBetween,
  turnOf,
  type HullInput,
  type Point,
} from '@/algorithms/geometry/points';
import { describeSnapshot } from '@/engine/describe';
import { sourceLines, type AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const HULL_PAGES = [grahamScan, monotoneChain, jarvisMarch];
const ALL_PAGES: AlgorithmMeta<'graph'>[] = [
  orientationTest,
  grahamScan,
  monotoneChain,
  jarvisMarch,
  pointInPolygon,
];
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

/** The labels an auxiliary row is showing, whatever kind it was declared as. */
function auxLabels(trace: Trace<'graph'>, name: string): string[] {
  const state = last(trace).auxiliary[name]?.state;
  return Array.isArray(state) ? state.map((v) => String(v)) : [];
}

/** Unordered label pairs for every edge drawn in the final frame. */
function finalSegments(trace: Trace<'graph'>): Set<string> {
  const snapshot = last(trace);
  const out = new Set<string>();
  for (const edge of Object.values(snapshot.edges)) {
    const from = snapshot.nodes[edge.from]?.label ?? edge.from;
    const to = snapshot.nodes[edge.to]?.label ?? edge.to;
    out.add([from, to].sort().join('-'));
  }
  return out;
}

const messages = (trace: Trace<'graph'>): string[] =>
  trace.events.flatMap((e) => (typeof e.message === 'string' ? [e.message] : []));

/** How many orientation tests a page narrated: one message per cross product it worked out. */
const turnTests = (trace: Trace<'graph'>): number =>
  messages(trace).filter((m) => m.includes('cross product') || m.includes('cross(')).length;

/** The hull each page reports, read out of the row it fills in as it works. */
const REPORTED: Record<string, string> = {
  'graham-scan': 'stack',
  'monotone-chain': 'chain',
  'jarvis-march': 'hull',
};

/** The reference hull as labels, anticlockwise from the lowest then leftmost point. */
function referenceLabels(points: readonly Point[]): string[] {
  return bruteForceHull(points).map((p) => {
    const index = points.findIndex((q) => samePoint(p, q));
    return labelFor(index);
  });
}

/** A cycle written from a fixed starting label, so two orderings of one ring compare equal. */
function rotateTo(labels: readonly string[], start: string): string[] {
  const at = labels.indexOf(start);
  if (at < 0) return [...labels];
  return [...labels.slice(at), ...labels.slice(0, at)];
}

/** Twice the signed area of a ring: positive when it is written anticlockwise. */
function signedArea(ring: readonly Point[]): number {
  let total = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = pointAt(ring, i);
    const b = pointAt(ring, (i + 1) % ring.length);
    total += a.x * b.y - b.x * a.y;
  }
  return total;
}

/** The points a page named, in the order it named them. */
function ringOf(labels: readonly string[], points: readonly Point[]): Point[] {
  return labels.map((label) =>
    pointAt(
      points,
      points.findIndex((_, i) => labelFor(i) === label),
    ),
  );
}

function segmentsOf(cycle: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < cycle.length; i++) {
    const a = cycle[i] ?? '';
    const b = cycle[(i + 1) % cycle.length] ?? '';
    out.add([a, b].sort().join('-'));
  }
  return out;
}

/**
 * The scalar operations a displayed formula actually spends, with `//` comments stripped first:
 * the orientation comments spell out the ray `a -> b`, and that minus sign is prose, not arithmetic.
 */
function displayedArithmetic(source: string): {
  subtractions: number;
  multiplications: number;
  code: string;
} {
  const code = sourceLines(source)
    .map((line) => line.replace(/\/\/.*/, ''))
    .join('\n');
  const count = (op: RegExp) => (code.match(op) ?? []).length;
  return { subtractions: count(/-/g), multiplications: count(/\*/g), code };
}

/** Small counts as the narration spells them. */
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

// ---------------------------------------------------------------------------

describe('geometry: the shared primitives', () => {
  it('gives the cross product the sign the picture has', () => {
    const origin = { x: 0, y: 0 };
    const right = { x: 4, y: 0 };
    expect(turnOf(cross(origin, right, { x: 2, y: 3 }))).toBe('left');
    expect(turnOf(cross(origin, right, { x: 2, y: -3 }))).toBe('right');
    expect(turnOf(cross(origin, right, { x: 9, y: 0 }))).toBe('collinear');
    // Swapping the last two arguments flips the sign and nothing else.
    expect(cross(origin, right, { x: 2, y: 3 })).toBe(-cross(origin, { x: 2, y: 3 }, right));
  });

  it('knows when a collinear point is on the segment and when it is past the end', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 6, y: 3 };
    expect(strictlyBetween(a, b, { x: 2, y: 1 })).toBe(true);
    expect(strictlyBetween(a, b, { x: 8, y: 4 })).toBe(false);
    expect(strictlyBetween(a, b, { x: -2, y: -1 })).toBe(false);
    expect(strictlyBetween(a, b, a)).toBe(false);
    expect(strictlyBetween(a, b, b)).toBe(false);
  });

  it('builds the hull from the definition, in one orientation, from one starting point', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 6 },
      { x: 0, y: 6 },
      { x: 3, y: 3 },
    ];
    expect(bruteForceHull(square)).toEqual([
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 6 },
      { x: 0, y: 6 },
    ]);
    // Every rotation and reversal of the input gives the same list back.
    for (let shift = 0; shift < square.length; shift++) {
      const rotated = [...square.slice(shift), ...square.slice(0, shift)];
      expect(bruteForceHull(rotated)).toEqual(bruteForceHull(square));
      expect(bruteForceHull([...rotated].reverse())).toEqual(bruteForceHull(square));
    }
    // Degenerate sets have no hull rather than a wrong one.
    expect(bruteForceHull([{ x: 1, y: 1 }])).toEqual([]);
    expect(
      bruteForceHull([
        { x: 1, y: 1 },
        { x: 2, y: 2 },
        { x: 3, y: 3 },
      ]),
    ).toEqual([]);
  });

  it('drops points that lie along a hull edge rather than at a corner of it', () => {
    const withMidpoints = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 6 },
      { x: 3, y: 6 },
      { x: 0, y: 6 },
    ];
    expect(bruteForceHull(withMidpoints)).toEqual([
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 6 },
      { x: 0, y: 6 },
    ]);
  });

  it('generates a drawable point set on every seed', () => {
    for (const seed of SEEDS) {
      const input = generateHullInput(seed);
      const points = hullPoints(input);
      expect(points.length, `seed ${seed}`).toBe(input.points);
      expect(new Set(points.map((p) => `${p.x},${p.y}`)).size, `seed ${seed}`).toBe(points.length);
      for (const p of points) {
        expect(Number.isInteger(p.x) && Number.isInteger(p.y), `seed ${seed}`).toBe(true);
        expect(p.x >= 0 && p.x <= 10 && p.y >= 0 && p.y <= 10, `seed ${seed}`).toBe(true);
      }
      // Nothing to show without both a hull and something inside it.
      expect(bruteForceHull(points).length, `seed ${seed} hull`).toBeGreaterThanOrEqual(3);
      expect(interiorCount(points), `seed ${seed} interior`).toBeGreaterThanOrEqual(1);
      // Two points closer than this have coordinate labels that overlap on the canvas.
      for (let i = 0; i < points.length; i++)
        for (let j = i + 1; j < points.length; j++) {
          const a = pointAt(points, i);
          const b = pointAt(points, j);
          expect(
            (a.x - b.x) ** 2 + (a.y - b.y) ** 2,
            `seed ${seed}: ${i} and ${j}`,
          ).toBeGreaterThan(3);
        }
    }
  });

  it('offers an arrangement where every point is a corner and one where almost none is', () => {
    for (let n = 5; n <= 10; n++) {
      const convex = hullPoints({ points: n, arrangement: 'all on the hull' });
      expect(convex.length, `convex ${n}`).toBe(n);
      expect(bruteForceHull(convex).length, `convex ${n}`).toBe(n);
      const few = hullPoints({ points: n, arrangement: 'few on the hull' });
      expect(few.length, `few ${n}`).toBe(n);
      expect(bruteForceHull(few).length, `few ${n}`).toBe(4);
    }
    expect(ARRANGEMENTS).toContain('scattered');
  });
});

// ---------------------------------------------------------------------------

describe('Orientation of three points', () => {
  it('reads every triple the way the cross product says', () => {
    for (const layout of LAYOUTS) {
      const { points, triples } = orientationLayout({ layout });
      const trace = orientationTest.run({ layout });
      const said = messages(trace);
      for (const [i, j, k] of triples) {
        const value = cross(pointAt(points, i), pointAt(points, j), pointAt(points, k));
        const line = said.find((m) => m.includes(`= ${signed(value)}. That number is twice`));
        expect(line, `${layout} ${i},${j},${k}`).toBeDefined();
      }
      // Every layout shows a left turn, a right turn and a flat triple.
      const kinds = triples.map(([i, j, k]) =>
        turnOf(cross(pointAt(points, i), pointAt(points, j), pointAt(points, k))),
      );
      expect(new Set(kinds).size, layout).toBe(3);
    }
  });

  it('names the turn each triple actually makes, and tallies the three answers', () => {
    for (const layout of LAYOUTS) {
      const { points, triples } = orientationLayout({ layout });
      const said = messages(orientationTest.run({ layout }));
      const expected: Record<string, number> = { left: 0, right: 0, collinear: 0 };
      for (const [i, j, k] of triples) {
        const kind = turnOf(cross(pointAt(points, i), pointAt(points, j), pointAt(points, k)));
        expected[kind] = (expected[kind] ?? 0) + 1;
        const [la, lb, lc] = [labelFor(i), labelFor(j), labelFor(k)];
        const wanted =
          kind === 'collinear'
            ? `so ${lc} lies on the line through ${la} and ${lb}`
            : `${la} → ${lb} → ${lc} is a ${kind} turn`;
        expect(
          said.some((m) => m.includes(wanted)),
          `${layout}: ${wanted}`,
        ).toBe(true);
      }
      const trace = orientationTest.run({ layout });
      expect(last(trace).auxiliary.turns?.state, layout).toEqual(expected);
    }
  });

  it('counts the three answers and shows the collinear one', () => {
    const trace = orientationTest.run({ layout: 'zigzag' });
    const state = last(trace).auxiliary.turns?.state as Record<string, number> | undefined;
    const count = (key: string) => state?.[key] ?? -1;
    expect(count('left') + count('right') + count('collinear')).toBe(4);
    expect(count('collinear')).toBe(1);
    expect(messages(trace).some((m) => m.includes('the triangle is flat'))).toBe(true);
  });

  it('shows the two vectors as edges and takes them down again', () => {
    const trace = orientationTest.run({ layout: 'fan' });
    expect(Object.keys(last(trace).edges)).toHaveLength(0);
    expect(trace.events.filter((e) => e.type === 'addEdge')).toHaveLength(8);
    expect(trace.events.filter((e) => e.type === 'removeEdge')).toHaveLength(8);
  });

  it('picks a different layout per seed and every one has all three answers', () => {
    const layouts = SEEDS.map((seed) => generateOrientationInput(seed).layout);
    expect(new Set(layouts).size).toBe(LAYOUTS.length);
  });

  it('prices the primitive at the arithmetic its displayed source really spends', () => {
    // Counted off the formula on screen, never copied from the sentence: the code is the only
    // authority on its own cost, so rewriting the formula forces the narration to follow.
    const { subtractions, multiplications, code } = displayedArithmetic(orientationTest.source.ts);
    expect(subtractions).toBeGreaterThan(0);
    expect(multiplications).toBeGreaterThan(0);
    const cost =
      `${NUMBER_WORDS[subtractions] ?? subtractions} subtractions and ` +
      `${NUMBER_WORDS[multiplications] ?? multiplications} multiplications`;
    // The same sentence promises no division and no square root; the formula has to keep that.
    expect(code).not.toContain('/');
    expect(code.toLowerCase()).not.toContain('sqrt');
    for (const layout of LAYOUTS) {
      const priced = messages(orientationTest.run({ layout })).filter((m) =>
        m.includes('subtractions and'),
      );
      expect(priced, layout).toHaveLength(1);
      expect(priced[0]?.toLowerCase(), `${layout}: "${cost}"`).toContain(cost);
    }
  });
});

// ---------------------------------------------------------------------------

describe('convex hulls', () => {
  const cases: HullInput[] = [
    ...SEEDS.map((seed) => generateHullInput(seed)),
    { points: 8, arrangement: 'all on the hull' },
    { points: 6, arrangement: 'all on the hull' },
    { points: 10, arrangement: 'few on the hull' },
    { points: 7, arrangement: 'along an edge' },
    { points: 10, arrangement: 'along an edge' },
  ];

  for (const page of HULL_PAGES) {
    describe(page.name, () => {
      it('finds the hull brute force finds, as a ring and as drawn segments', () => {
        for (const input of cases) {
          const points = hullPoints(input);
          const trace = page.run(input);
          const expected = referenceLabels(points);
          const reported = auxLabels(trace, REPORTED[page.id] ?? '');
          const where = `${page.id} ${input.points} ${input.arrangement}`;
          expect(reported.length, where).toBe(expected.length);
          // Every page walks the ring anticlockwise; only where it starts differs.
          expect(rotateTo(reported, expected[0] ?? ''), where).toEqual(expected);
          // What was drawn has to be the same ring as what was reported.
          expect(finalSegments(trace), where).toEqual(segmentsOf(expected));
        }
      });

      it('leaves every interior point marked and every corner not', () => {
        const input = generateHullInput(2);
        const points = hullPoints(input);
        const trace = page.run(input);
        const snapshot = last(trace);
        const muted = new Set(
          snapshot.highlights
            .filter((h) => h.style === 'muted')
            .flatMap((h) => h.ids)
            .map((id) => snapshot.nodes[id]?.label ?? id),
        );
        const corners = new Set(referenceLabels(points));
        expect([...muted].sort()).toEqual(
          points
            .map((_, i) => labelFor(i))
            .filter((l) => !corners.has(l))
            .sort(),
        );
      });

      it('writes the ring anticlockwise, from the point the algorithm starts at', () => {
        for (const input of cases) {
          const points = hullPoints(input);
          const reported = auxLabels(page.run(input), REPORTED[page.id] ?? '');
          const where = `${page.id} ${input.points} ${input.arrangement}`;
          expect(signedArea(ringOf(reported, points)), where).toBeGreaterThan(0);
          // Graham's scan and Jarvis's march both wrap from the lowest point; the monotone
          // chain sweeps left to right, so its ring starts at the leftmost one instead.
          const start = page.id === 'monotone-chain' ? leftmostIndex(points) : lowestIndex(points);
          expect(reported[0], where).toBe(labelFor(start));
        }
      });

      it('uses the orientation test on every seed', () => {
        for (const seed of SEEDS) {
          const trace = page.run(page.generateInput(seed));
          expect(
            messages(trace).some((m) => m.includes('cross product') || m.includes('cross(')),
            `${page.id} seed ${seed}`,
          ).toBe(true);
        }
      });

      it('keeps a point that lies along a hull edge out of the hull', () => {
        // A square with a point partway along each side: the case every hull implementation gets
        // wrong. This section drops them, so the hull is the four corners whatever n is.
        for (let n = 5; n <= 10; n++) {
          const input: HullInput = { points: n, arrangement: 'along an edge' };
          const points = hullPoints(input);
          const expected = referenceLabels(points);
          expect(expected, `n=${n}`).toEqual(['A', 'B', 'C', 'D']);
          const trace = page.run(input);
          const reported = auxLabels(trace, REPORTED[page.id] ?? '');
          expect(reported, `n=${n}`).toHaveLength(4);
          expect(rotateTo(reported, 'A'), `n=${n}`).toEqual(expected);
          expect(finalSegments(trace), `n=${n}`).toEqual(segmentsOf(expected));
        }
      });

      it('is deterministic', () => {
        const input = generateHullInput(3);
        expect(JSON.stringify(page.run(input).events)).toBe(JSON.stringify(page.run(input).events));
      });

      it('references only real, executable source lines', () => {
        for (const seed of SEEDS)
          expectValidLineReferences(page, page.run(page.generateInput(seed)));
      });
    });
  }

  it('all three agree with each other on every point set', () => {
    for (const input of cases) {
      const rings = HULL_PAGES.map((page) => {
        const reported = auxLabels(page.run(input), REPORTED[page.id] ?? '');
        return rotateTo(reported, reported.slice().sort()[0] ?? '').join(' ');
      });
      expect(new Set(rings).size, `${input.points} ${input.arrangement}`).toBe(1);
    }
  });

  it("Jarvis's cost follows the hull size, not just the point count", () => {
    const few: HullInput = { points: 10, arrangement: 'few on the hull' };
    const all: HullInput = { points: 10, arrangement: 'all on the hull' };
    // The same number of points either way: only h differs, which is the whole claim.
    expect(hullPoints(few)).toHaveLength(10);
    expect(hullPoints(all)).toHaveLength(10);
    expect(bruteForceHull(hullPoints(few))).toHaveLength(4);
    expect(bruteForceHull(hullPoints(all))).toHaveLength(10);

    const small = jarvisMarch.run(few);
    const large = jarvisMarch.run(all);
    const reported = (trace: Trace<'graph'>) =>
      (last(trace).auxiliary.cost?.state as Record<string, number> | undefined)?.['turn tests'] ??
      0;
    expect(small.events.length).toBeLessThan(large.events.length);
    // h goes from 4 to 10, so the sweeps do too: the cost has to more than double.
    expect(reported(large)).toBeGreaterThan(2 * reported(small));
    expect(reported(small)).toBe(turnTests(small));
    expect(reported(large)).toBe(turnTests(large));

    // Neither n log n hull does anything like that on the same two sets.
    for (const page of [grahamScan, monotoneChain]) {
      const a = turnTests(page.run(few));
      const b = turnTests(page.run(all));
      expect(Math.max(a, b), page.id).toBeLessThan(2 * Math.min(a, b));
      expect(Math.max(a, b), page.id).toBeLessThan(reported(large));
    }
  });

  it("Graham's scan pushes every point once and pops the ones that are not corners", () => {
    const input = generateHullInput(2);
    const points = hullPoints(input);
    const hull = bruteForceHull(points);
    const trace = grahamScan.run(input);
    // One edge per push, plus the edge that closes the ring.
    expect(trace.events.filter((e) => e.type === 'addEdge')).toHaveLength(points.length);
    expect(trace.events.filter((e) => e.type === 'removeEdge')).toHaveLength(
      points.length - hull.length,
    );
    expect(messages(trace).some((m) => m.includes('anticlockwise'))).toBe(true);
    expect(last(trace).pointers.pivot).toBe(`p${lowestIndex(points)}`);
  });

  it('the monotone chain builds a lower half and then an upper half', () => {
    const trace = monotoneChain.run(generateHullInput(2));
    const said = messages(trace);
    const lower = said.findIndex((m) => m.includes('That is the lower hull'));
    expect(lower).toBeGreaterThan(0);
    expect(said.slice(0, lower).some((m) => m.includes('upper hull'))).toBe(false);
    expect(said.slice(lower).some((m) => m.includes('upper hull'))).toBe(true);
    const snapshot = last(trace);
    // The two halves are drawn in different colours, and together they are the whole ring.
    const styles = new Set(
      snapshot.edgeHighlights.filter((h) => h.ids.length > 0).map((h) => h.style),
    );
    expect(styles).toEqual(new Set(['path', 'visited']));
  });
});

// ---------------------------------------------------------------------------

describe('Point in polygon', () => {
  it('agrees with the angle-sum test on every shape and every query', () => {
    for (const shape of SHAPES) {
      const { vertices, queries } = polygonOf({ shape });
      const trace = pointInPolygon.run({ shape });
      const snapshot = last(trace);
      const marked = (style: string) =>
        new Set(
          snapshot.highlights
            .filter((h) => h.style === style)
            .flatMap((h) => h.ids)
            .map((id) => snapshot.nodes[id]?.label ?? id),
        );
      const insideLabels = marked('found');
      const outsideLabels = marked('muted');
      queries.forEach((q, i) => {
        const expected = angleSumContains(vertices, q);
        const where = `${shape} q${i}`;
        expect(onBoundary(vertices, q), where).toBe(false);
        expect(insideLabels.has(`q${i}`), where).toBe(expected);
        expect(outsideLabels.has(`q${i}`), where).toBe(!expected);
      });
      expect(
        queries.some((q) => angleSumContains(vertices, q)),
        shape,
      ).toBe(true);
    }
  });

  it('counts the crossings on screen and reports them', () => {
    for (const shape of SHAPES) {
      const { vertices, queries } = polygonOf({ shape });
      const said = messages(pointInPolygon.run({ shape }));
      queries.forEach((q, i) => {
        let expected = 0;
        for (let e = 0; e < vertices.length; e++) {
          const a = pointAt(vertices, e);
          const b = pointAt(vertices, (e + 1) % vertices.length);
          if (a.y > q.y !== b.y > q.y) {
            const x = a.x + ((q.y - a.y) / (b.y - a.y)) * (b.x - a.x);
            if (x > q.x) expected++;
          }
        }
        const verdict = said.find((m) => m.startsWith(`${expected} `) && m.includes(`so q${i} is`));
        expect(verdict, `${shape} q${i} expected ${expected}`).toBeDefined();
      });
    }
  });

  it('sends a ray straight through a corner on every shape, and says so', () => {
    for (const shape of SHAPES) {
      const { vertices, queries } = polygonOf({ shape });
      const grazes = queries.filter((q) => vertices.some((v) => v.y === q.y));
      expect(grazes.length, shape).toBeGreaterThan(0);
      expect(
        messages(pointInPolygon.run({ shape })).some((m) => m.includes('deliberately lopsided')),
        shape,
      ).toBe(true);
    }
  });

  it('explains a corner on the ray the way the half-open test actually counts it', () => {
    // How many of corner i's two edges the height test marks as spanning the ray through q.
    // A corner on the ray is seen by an edge only when that edge's other end is strictly above
    // it, so a dip touching the ray is seen twice and a peak touching it not at all.
    const timesCounted = (vertices: readonly Point[], i: number, q: Point): number => {
      const n = vertices.length;
      const v = pointAt(vertices, i);
      return [pointAt(vertices, (i + n - 1) % n), pointAt(vertices, (i + 1) % n)].filter(
        (other) => v.y > q.y !== other.y > q.y,
      ).length;
    };
    const multiplicities = (shape: string): Set<number> => {
      const { vertices, queries } = polygonOf({ shape });
      const out = new Set<number>();
      queries.forEach((q) => {
        vertices.forEach((v, i) => {
          if (v.y === q.y) out.add(timesCounted(vertices, i, q));
        });
      });
      return out;
    };
    // The two shapes the page ships that contradict "counted by exactly one edge": the comb's
    // notch tip D is counted by both its edges, the chevron's peaks A and C by neither.
    expect(multiplicities('comb').has(2)).toBe(true);
    expect(multiplicities('chevron').has(0)).toBe(true);

    const explanation = messages(pointInPolygon.run({ shape: 'comb' })).find((m) =>
      m.includes('deliberately lopsided'),
    );
    expect(explanation).toBeDefined();
    expect(explanation).toContain('counted once');
    expect(explanation).toContain('counted twice');
    expect(explanation).toContain('not counted at all');
    // Parity is what survives the double count, and the page has to say so rather than deny
    // that the double count happens.
    expect(explanation).toContain('even');
    expect(explanation).not.toMatch(/never by both|exactly one of its two edges/);

    // And the run really does count the comb's corner D twice: both of its edges meet the ray
    // at x = 6, both to the right of q0 at (3, 4), taking the tally from 1 to 3.
    const comb = messages(pointInPolygon.run({ shape: 'comb' }));
    const counted = comb.filter((m) => m.startsWith('That is to the right of q0, so it counts'));
    expect(comb.filter((m) => m.includes('meets the ray at x = 6.'))).toHaveLength(2);
    expect(counted.at(-1)).toContain('3 crossings so far');
    // The chevron's q1 sits level with corner A, and no edge counts it at all.
    expect(messages(pointInPolygon.run({ shape: 'chevron' }))).toContain(
      '0 crossings in total — even, so q1 is outside. The ray ends where it started, outside, ' +
        'so it must have come back out of everything it went into.',
    );
  });

  it('takes the ray down again and leaves every query point on the canvas', () => {
    const { queries } = polygonOf({ shape: 'comb' });
    const snapshot = last(pointInPolygon.run({ shape: 'comb' }));
    const labels = Object.values(snapshot.nodes).map((node) => node.label);
    for (let i = 0; i < queries.length; i++) expect(labels).toContain(`q${i}`);
    expect(labels).not.toContain('ray');
  });

  it('is deterministic', () => {
    expect(JSON.stringify(pointInPolygon.run({ shape: 'comb' }).events)).toBe(
      JSON.stringify(pointInPolygon.run({ shape: 'comb' }).events),
    );
  });

  it('references only real, executable source lines', () => {
    for (const seed of SEEDS)
      expectValidLineReferences(pointInPolygon, pointInPolygon.run(generatePolygonInput(seed)));
  });
});

// ---------------------------------------------------------------------------
// The catalogue-wide invariants, replicated here because registration has not
// reached these pages yet.
// ---------------------------------------------------------------------------

describe('geometry pages meet the catalogue invariants', () => {
  it('says something different at the end of every run than at the start', () => {
    for (const page of ALL_PAGES) {
      for (const seed of SEEDS) {
        const trace = page.run(page.generateInput(seed));
        const first = describeSnapshot(trace.structure, trace.initial);
        const final = describeSnapshot(trace.structure, trace.snapshots.at(-1) ?? trace.initial);
        expect(final, `${page.id} seed ${seed}`).not.toBe(first);
        for (const text of [first, final]) {
          expect(text.length, page.id).toBeGreaterThan(0);
          expect(text.endsWith('.'), `${page.id}: ${text}`).toBe(true);
          expect(text, page.id).not.toContain('undefined');
          expect(text, page.id).not.toContain('NaN');
        }
      }
    }
  });

  it('never narrates a count of one with a plural noun', () => {
    const nouns = [
      'candidates',
      'cells',
      'corners',
      'crossings',
      'edges',
      'flat ones',
      'left turns',
      'nodes',
      'passes',
      'points',
      'right turns',
      'steps',
      'sweeps',
      'triples',
      'turn tests',
      'turns',
      'vertices',
    ];
    const bad = new RegExp(`\\b1 (${nouns.join('|')})\\b`);
    for (const page of ALL_PAGES) {
      for (const seed of SEEDS) {
        for (const message of messages(page.run(page.generateInput(seed)))) {
          expect(bad.test(message), `${page.id} seed ${seed}: ${message}`).toBe(false);
        }
      }
    }
  });

  it('narrates every step it needs to and never leaves a number unformatted', () => {
    for (const page of ALL_PAGES) {
      const trace = page.run(page.generateInput(1));
      expect(trace.events.length, page.id).toBeGreaterThan(10);
      for (const message of messages(trace)) {
        expect(message, page.id).not.toContain('undefined');
        expect(message, page.id).not.toContain('NaN');
        expect(message.trim().length, page.id).toBeGreaterThan(0);
      }
    }
  });

  it('draws every point inside the canvas, at a position of its own', () => {
    for (const page of ALL_PAGES) {
      for (const seed of SEEDS) {
        const trace = page.run(page.generateInput(seed));
        const snapshot = last(trace);
        const seen = new Set<string>();
        for (const node of Object.values(snapshot.nodes)) {
          const pos = node.pos;
          expect(pos, `${page.id} ${node.id}`).not.toBeNull();
          if (!pos) continue;
          expect(pos.x, `${page.id} ${node.id}`).toBeGreaterThanOrEqual(0.07);
          expect(pos.x, `${page.id} ${node.id}`).toBeLessThanOrEqual(0.93);
          expect(pos.y, `${page.id} ${node.id}`).toBeGreaterThanOrEqual(0.07);
          expect(pos.y, `${page.id} ${node.id}`).toBeLessThanOrEqual(0.93);
          const key = `${pos.x},${pos.y}`;
          expect(seen.has(key), `${page.id} ${node.id} sits on another node`).toBe(false);
          seen.add(key);
        }
      }
    }
  });

  it('labels every node with something a node can hold', () => {
    for (const page of ALL_PAGES) {
      const snapshot = last(page.run(page.generateInput(0)));
      for (const node of Object.values(snapshot.nodes)) {
        expect(node.label.length, `${page.id} ${node.id}`).toBeLessThanOrEqual(4);
        for (const [key, value] of Object.entries(node.meta)) {
          expect(`${key}=${value}`.length, `${page.id} ${node.id}`).toBeLessThanOrEqual(8);
        }
      }
    }
  });
});
