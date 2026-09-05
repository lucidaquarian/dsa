import { createRng } from '@/engine/random';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { InputSchema } from '@/engine/registry';

/**
 * The point type, the grid the whole section lives on, and the two primitives every page in it
 * rests on: the cross product and a hull computed straight from the definition.
 *
 * Coordinates are integers, always. A cross product of integers is an integer, so "the sign of
 * the cross product" is a decision no rounding can spoil, the arithmetic in the narration is
 * short enough to read, and no test in the section has to reason about floating point.
 */
export interface Point {
  x: number;
  y: number;
}

/** Both coordinates run 0..10. */
export const GRID = 10;

/**
 * How much of the unit square is left as a border. A node drawn nearer the edge than this has
 * its coordinate label flipped to the other side of the circle, which reads as an error.
 */
const MARGIN = 0.08;

/**
 * Twice the signed area of the triangle a, b, c: positive when c is left of the ray a→b,
 * negative when it is right of it, zero when the three are on one line.
 */
export function cross(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export type Turn = 'left' | 'right' | 'collinear';

export function turnOf(value: number): Turn {
  if (value > 0) return 'left';
  if (value < 0) return 'right';
  return 'collinear';
}

/**
 * Grid coordinates as a position in the unit square. The grid's y points up and the screen's
 * points down, so this flips it: without the flip every left turn would be drawn as a right one.
 */
export function unitPos(p: Point): { x: number; y: number } {
  const span = 1 - 2 * MARGIN;
  return { x: MARGIN + (p.x / GRID) * span, y: MARGIN + ((GRID - p.y) / GRID) * span };
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Point names are single letters: about four characters fit inside a node, and 12 do not. */
export function labelFor(index: number): string {
  return ALPHABET[index % ALPHABET.length] ?? 'Z';
}

export function idFor(index: number): string {
  return `p${index}`;
}

/**
 * A number for the narration, with a real minus sign rather than a hyphen. "−12" is read as a
 * negative number; "-12" beside a "×" is read as a typo.
 */
export function signed(value: number): string {
  return value < 0 ? `\u2212${-value}` : String(value);
}

/** The same, but bracketed when negative, so "2×0 \u2212 (\u22123)×4" does not run two signs together. */
export function factor(value: number): string {
  return value < 0 ? `(\u2212${-value})` : String(value);
}

/** The coordinate that sits beside a node. Kept to "3,7" so two neighbours' labels do not meet. */
export function coordLabel(p: Point): string {
  return `${p.x},${p.y}`;
}

/** Bounds-checked read, so nothing in this file needs a non-null assertion. */
export function pointAt(points: readonly Point[], index: number): Point {
  const p = points[index];
  if (!p) throw new RangeError(`No point at index ${index}`);
  return p;
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Points at fixed positions, with the given index pairs joined. Every node carries a position. */
export function pointSpec(
  points: readonly Point[],
  edges: readonly (readonly [number, number])[] = [],
): GraphSpec {
  return {
    directed: false,
    weighted: false,
    nodes: points.map((p, i) => ({ id: idFor(i), label: labelFor(i), pos: unitPos(p) })),
    edges: edges.map(([from, to]) => ({ from: idFor(from), to: idFor(to) })),
  };
}

/** The pivot Graham's scan and Jarvis's march both start from: lowest y, ties to the left. */
export function lowestIndex(points: readonly Point[]): number {
  let best = 0;
  for (let i = 1; i < points.length; i++) {
    const p = pointAt(points, i);
    const b = pointAt(points, best);
    if (p.y < b.y || (p.y === b.y && p.x < b.x)) best = i;
  }
  return best;
}

/** Where the monotone chain starts: leftmost, ties to the bottom. */
export function leftmostIndex(points: readonly Point[]): number {
  let best = 0;
  for (let i = 1; i < points.length; i++) {
    const p = pointAt(points, i);
    const b = pointAt(points, best);
    if (p.x < b.x || (p.x === b.x && p.y < b.y)) best = i;
  }
  return best;
}

/** True when c sits on the segment a–b, strictly inside it. Only meaningful when cross is zero. */
export function strictlyBetween(a: Point, b: Point, c: Point): boolean {
  const along = (b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y);
  const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  return along > 0 && along < length;
}

export function distinct(points: readonly Point[]): Point[] {
  return points.filter((p, i) => points.findIndex((q) => samePoint(p, q)) === i);
}

/**
 * The convex hull straight from the definition, in O(n³): the ordered pair (a, b) is a hull edge
 * exactly when no point is right of the ray a→b, and no point on the line a–b lies outside the
 * segment (which would mean a→b is only part of a longer edge). A point on the line but strictly
 * between a and b is allowed and is therefore dropped — this hull carries corners only, which is
 * the convention all three hull pages follow.
 *
 * The result runs anticlockwise from the lowest, then leftmost point. Fewer than three
 * distinct points, or all of them on one line, has no hull and returns an empty list.
 */
export function bruteForceHull(points: readonly Point[]): Point[] {
  const pts = distinct(points);
  if (pts.length < 3) return [];
  const next = new Map<number, number>();
  for (let i = 0; i < pts.length; i++) {
    for (let j = 0; j < pts.length; j++) {
      if (i === j) continue;
      const a = pointAt(pts, i);
      const b = pointAt(pts, j);
      let edge = true;
      for (let k = 0; k < pts.length && edge; k++) {
        if (k === i || k === j) continue;
        const c = pointAt(pts, k);
        const side = cross(a, b, c);
        if (side < 0 || (side === 0 && !strictlyBetween(a, b, c))) edge = false;
      }
      // A hull vertex has exactly one successor. Two would mean the "no point to the right"
      // test had been weakened, so refuse rather than pick one and look right anyway.
      if (edge && next.has(i)) return [];
      if (edge) next.set(i, j);
    }
  }
  const start = lowestIndex(pts);
  const cycle: Point[] = [];
  let at = start;
  for (let guard = 0; guard <= pts.length; guard++) {
    cycle.push(pointAt(pts, at));
    const to = next.get(at);
    if (to === undefined) return [];
    at = to;
    if (at === start) return cycle.length >= 3 ? cycle : [];
  }
  return [];
}

/** How many of the points are strictly inside the hull. */
export function interiorCount(points: readonly Point[]): number {
  return distinct(points).length - bruteForceHull(points).length;
}

// ---------------------------------------------------------------------------
// The orientation page: a handful of named point sets, each with a triple of
// every kind in it. Hand-placed rather than generated, because the page is
// about the three answers and a random set need not contain all three.
// ---------------------------------------------------------------------------

export const LAYOUTS = ['zigzag', 'fan', 'spread'] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface OrientationInput {
  layout: string;
}

export const orientationSchema: InputSchema = {
  fields: [
    { kind: 'select', key: 'layout', label: 'Points', options: [...LAYOUTS], default: 'zigzag' },
  ],
};

export function generateOrientationInput(seed: number): OrientationInput {
  return { layout: LAYOUTS[seed % LAYOUTS.length] ?? 'zigzag' };
}

interface LayoutSpec {
  points: Point[];
  triples: [number, number, number][];
}

const LAYOUT_SPECS: Record<Layout, LayoutSpec> = {
  // Alternating peaks, so consecutive triples turn opposite ways and A, C, E share a line.
  zigzag: {
    points: [
      { x: 1, y: 5 },
      { x: 3, y: 2 },
      { x: 5, y: 5 },
      { x: 7, y: 2 },
      { x: 9, y: 5 },
    ],
    triples: [
      [0, 1, 2],
      [1, 2, 3],
      [0, 2, 4],
      [2, 3, 4],
    ],
  },
  // Rays out of the corner A, one of which carries C and D both.
  fan: {
    points: [
      { x: 1, y: 1 },
      { x: 9, y: 2 },
      { x: 5, y: 3 },
      { x: 9, y: 5 },
      { x: 2, y: 8 },
    ],
    triples: [
      [0, 1, 2],
      [0, 4, 1],
      [0, 2, 3],
      [1, 2, 4],
    ],
  },
  // A, B, C on one line with two points off it, so the same first two points give all three answers.
  spread: {
    points: [
      { x: 1, y: 1 },
      { x: 4, y: 3 },
      { x: 7, y: 5 },
      { x: 9, y: 2 },
      { x: 3, y: 8 },
    ],
    triples: [
      [0, 1, 4],
      [0, 1, 3],
      [0, 1, 2],
      [3, 2, 4],
    ],
  },
};

export function layoutOf(input: OrientationInput): Layout {
  const found = LAYOUTS.find((l) => l === input.layout);
  return found ?? 'zigzag';
}

export function orientationLayout(input: OrientationInput): LayoutSpec {
  return LAYOUT_SPECS[layoutOf(input)];
}

// ---------------------------------------------------------------------------
// The hull pages: one input shared by all three, so the same point set can be
// run through Graham's scan, the monotone chain and Jarvis's march and compared.
// ---------------------------------------------------------------------------

export const ARRANGEMENTS = [
  'scattered',
  'few on the hull',
  'all on the hull',
  'along an edge',
] as const;
export type Arrangement = (typeof ARRANGEMENTS)[number];

export interface HullInput {
  points: number;
  arrangement: string;
}

export const hullSchema: InputSchema = {
  fields: [
    { kind: 'int', key: 'points', label: 'Points', range: [5, 10], default: 8 },
    {
      kind: 'select',
      key: 'arrangement',
      label: 'Arrangement',
      options: [...ARRANGEMENTS],
      default: 'scattered',
    },
  ],
};

/**
 * Never "all on the hull": a set with no interior point shows none of the discarding that the
 * hull pages are about, and Jarvis's march would have nothing to be slow about. That arrangement
 * stays available in the panel, where choosing it is the point.
 */
export function generateHullInput(seed: number): HullInput {
  return {
    points: 7 + (seed % 4),
    arrangement: Math.floor(seed / 4) % 2 === 0 ? 'scattered' : 'few on the hull',
  };
}

export function arrangementOf(input: HullInput): Arrangement {
  const found = ARRANGEMENTS.find((a) => a === input.arrangement);
  return found ?? 'scattered';
}

function clampCount(n: number): number {
  return Math.max(5, Math.min(10, Math.round(n)));
}

/** Convex polygons on the grid, every vertex a corner. Checked for convexity by the tests. */
const CONVEX: Record<number, Point[]> = {
  5: [
    { x: 1, y: 3 },
    { x: 5, y: 1 },
    { x: 9, y: 4 },
    { x: 7, y: 9 },
    { x: 2, y: 8 },
  ],
  6: [
    { x: 1, y: 4 },
    { x: 4, y: 1 },
    { x: 8, y: 2 },
    { x: 9, y: 6 },
    { x: 6, y: 9 },
    { x: 2, y: 8 },
  ],
  7: [
    { x: 1, y: 4 },
    { x: 3, y: 1 },
    { x: 7, y: 1 },
    { x: 9, y: 4 },
    { x: 8, y: 8 },
    { x: 4, y: 9 },
    { x: 1, y: 7 },
  ],
  8: [
    { x: 1, y: 4 },
    { x: 2, y: 2 },
    { x: 5, y: 1 },
    { x: 8, y: 2 },
    { x: 9, y: 5 },
    { x: 8, y: 8 },
    { x: 5, y: 9 },
    { x: 2, y: 7 },
  ],
  9: [
    { x: 1, y: 4 },
    { x: 2, y: 2 },
    { x: 4, y: 1 },
    { x: 7, y: 1 },
    { x: 9, y: 3 },
    { x: 9, y: 6 },
    { x: 7, y: 8 },
    { x: 4, y: 9 },
    { x: 2, y: 7 },
  ],
  10: [
    { x: 1, y: 4 },
    { x: 2, y: 2 },
    { x: 4, y: 1 },
    { x: 7, y: 1 },
    { x: 9, y: 3 },
    { x: 9, y: 6 },
    { x: 7, y: 8 },
    { x: 5, y: 9 },
    { x: 3, y: 8 },
    { x: 1, y: 6 },
  ],
};

/**
 * A square with a point partway along each side, then two inside it. The mid-edge points are on
 * the hull's boundary but are not corners of it, which is the case every hull implementation gets
 * wrong; this section drops them, and this arrangement exists so that choice can be watched.
 */
const ALONG_AN_EDGE: Point[] = [
  { x: 1, y: 1 },
  { x: 9, y: 1 },
  { x: 9, y: 9 },
  { x: 1, y: 9 },
  { x: 5, y: 1 },
  { x: 9, y: 5 },
  { x: 5, y: 9 },
  { x: 1, y: 5 },
  { x: 5, y: 5 },
  { x: 3, y: 4 },
];

/** The four corners every "few on the hull" set uses; the rest of the points go inside them. */
const QUAD: Point[] = [
  { x: 1, y: 2 },
  { x: 9, y: 1 },
  { x: 8, y: 9 },
  { x: 2, y: 8 },
];

/**
 * Two points nearer than this have coordinate labels that overlap and stop being readable. It is
 * squared because every coordinate is an integer and so is every squared distance.
 */
const MIN_GAP_SQUARED = 5;

function farEnough(placed: readonly Point[], p: Point, gapSquared: number): boolean {
  return placed.every((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= gapSquared);
}

function strictlyInsideQuad(p: Point): boolean {
  return QUAD.every((a, i) => cross(a, pointAt(QUAD, (i + 1) % QUAD.length), p) > 0);
}

function fewOnTheHull(n: number): Point[] {
  const rng = createRng(n * 7919 + 13);
  const pts = [...QUAD];
  for (let tries = 0; tries < 6000 && pts.length < n; tries++) {
    const p = { x: rng.int(2, 8), y: rng.int(2, 8) };
    if (strictlyInsideQuad(p) && farEnough(pts, p, 4)) pts.push(p);
  }
  return pts;
}

function scattered(n: number): Point[] {
  for (let attempt = 0; attempt < 64; attempt++) {
    const rng = createRng(n * 7717 + attempt * 131 + 3);
    const pts: Point[] = [];
    for (let tries = 0; tries < 4000 && pts.length < n; tries++) {
      const p = { x: rng.int(1, 9), y: rng.int(1, 9) };
      if (farEnough(pts, p, MIN_GAP_SQUARED)) pts.push(p);
    }
    if (pts.length < n) continue;
    const hull = bruteForceHull(pts);
    if (hull.length >= 3 && n - hull.length >= 1) return pts;
  }
  return fewOnTheHull(n);
}

/**
 * The point set, in the order the pages label and draw it. The order is deliberately not sorted:
 * a hull algorithm that quietly depended on the input order would go unnoticed on sorted input.
 */
export function hullPoints(input: HullInput): Point[] {
  const n = clampCount(input.points);
  switch (arrangementOf(input)) {
    case 'all on the hull':
      return CONVEX[n] ?? CONVEX[8] ?? [];
    case 'few on the hull':
      return fewOnTheHull(n);
    case 'along an edge':
      return ALONG_AN_EDGE.slice(0, n);
    default:
      return scattered(n);
  }
}

// ---------------------------------------------------------------------------
// The point-in-polygon page.
// ---------------------------------------------------------------------------

export const SHAPES = ['arrowhead', 'comb', 'chevron'] as const;
export type Shape = (typeof SHAPES)[number];

export interface PolygonInput {
  shape: string;
}

export const polygonSchema: InputSchema = {
  fields: [
    { kind: 'select', key: 'shape', label: 'Polygon', options: [...SHAPES], default: 'arrowhead' },
  ],
};

export function generatePolygonInput(seed: number): PolygonInput {
  return { shape: SHAPES[seed % SHAPES.length] ?? 'arrowhead' };
}

export interface PolygonCase {
  vertices: Point[];
  queries: Point[];
}

/**
 * Three non-convex polygons, each with the query points the page tests. Every set has a point
 * inside, and every set has a ray that runs exactly through a vertex — the case a hand-written
 * test would never think to include and a hand-written implementation gets wrong. No polygon
 * reaches past x = 8, so the far end of the ray at x = 10 never lands on top of a vertex.
 */
const POLYGONS: Record<Shape, PolygonCase> = {
  // A dart. The ray at y = 5 goes straight through both B and D, and each is a genuine crossing.
  arrowhead: {
    vertices: [
      { x: 1, y: 1 },
      { x: 8, y: 5 },
      { x: 1, y: 9 },
      { x: 4, y: 5 },
    ],
    queries: [
      { x: 6, y: 5 },
      { x: 2, y: 5 },
      { x: 4, y: 7 },
    ],
  },
  // Two teeth. The ray at y = 4 touches the notch tip D without passing through the boundary,
  // and the rule counts it twice, which leaves the parity right.
  comb: {
    vertices: [
      { x: 1, y: 1 },
      { x: 8, y: 1 },
      { x: 8, y: 8 },
      { x: 6, y: 4 },
      { x: 4, y: 8 },
      { x: 1, y: 5 },
    ],
    queries: [
      { x: 3, y: 4 },
      { x: 7, y: 7 },
      { x: 2, y: 2 },
    ],
  },
  // An arrow head pointing down. The ray at y = 7 grazes A and C, both local peaks, and counts
  // neither: the point is outside even though the ray met the boundary twice.
  chevron: {
    vertices: [
      { x: 1, y: 7 },
      { x: 4, y: 1 },
      { x: 7, y: 7 },
      { x: 4, y: 5 },
    ],
    queries: [
      { x: 2, y: 6 },
      { x: 3, y: 7 },
      { x: 4, y: 3 },
    ],
  },
};

export function shapeOf(input: PolygonInput): Shape {
  const found = SHAPES.find((s) => s === input.shape);
  return found ?? 'arrowhead';
}

export function polygonOf(input: PolygonInput): PolygonCase {
  return POLYGONS[shapeOf(input)];
}

/**
 * Inside or out, decided by the total angle the boundary subtends at q: a full turn either way
 * for a point inside a simple polygon, nothing for a point outside. It shares no idea with ray
 * casting — no ray, no parity, no crossings — which is what makes it worth testing against.
 * Undefined for a point on the boundary; `onBoundary` exists to rule that out first.
 */
export function angleSumContains(polygon: readonly Point[], q: Point): boolean {
  let total = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = pointAt(polygon, i);
    const b = pointAt(polygon, (i + 1) % polygon.length);
    const angle = Math.atan2(cross(q, a, b), (a.x - q.x) * (b.x - q.x) + (a.y - q.y) * (b.y - q.y));
    total += angle;
  }
  return Math.abs(total) > Math.PI;
}

/** True when q lies on an edge of the polygon, endpoints included. */
export function onBoundary(polygon: readonly Point[], q: Point): boolean {
  for (let i = 0; i < polygon.length; i++) {
    const a = pointAt(polygon, i);
    const b = pointAt(polygon, (i + 1) % polygon.length);
    if (samePoint(a, q)) return true;
    if (cross(a, b, q) === 0 && strictlyBetween(a, b, q)) return true;
  }
  return false;
}
