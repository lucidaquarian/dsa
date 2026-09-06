/**
 * The plane the four spatial pages are drawn on, and the point sets they run over.
 *
 * There is no spatial renderer in this project. The substitute used here is the **grid
 * renderer as a map of the plane**: one cell per lattice site, a point's letter written in
 * the cell it occupies, and every rectangle the algorithms reason about — a k-d tree's
 * region, a quad tree's quadrant, a query window, the strip beside a dividing line — drawn
 * as a highlighted block of cells. The boundary between two coloured blocks is a splitting
 * plane, drawn rather than described, which is the one thing these pages cannot do without.
 *
 * Coordinates are integers, so every boundary falls exactly on a cell edge and no rounding
 * decides which side of a split a point is on.
 */
import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import type { CellRef } from '@/engine/trace';
import { labelFor, type Point } from './points';

/** The plane the k-d tree, range tree and closest-pair pages use: coordinates 0..11. */
export const PLANE = 12;

/** The quad tree's plane. A power of two, so every quadrant boundary lands on a cell edge. */
export const QUAD_PLANE = 8;

/**
 * The grid's rows run downwards and the plane's y runs upwards, so row 0 is the top of the
 * plane. Without the flip every picture on these pages would be drawn upside down.
 */
export function rowOf(y: number, span: number): number {
  return span - 1 - y;
}

export function cellOf(p: Point, span: number): CellRef {
  return [rowOf(p.y, span), p.x];
}

/** Row headings are the y values, top down; column headings the x values, left to right. */
export function planeRowLabels(span: number): string[] {
  return Array.from({ length: span }, (_, r) => String(span - 1 - r));
}

export function planeColLabels(span: number): string[] {
  return Array.from({ length: span }, (_, c) => String(c));
}

/** An axis-aligned box of lattice sites, both ends included. Empty when a bound crosses over. */
export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function wholePlane(span: number): Rect {
  return { x0: 0, x1: span - 1, y0: 0, y1: span - 1 };
}

export function rectIsEmpty(r: Rect): boolean {
  return r.x1 < r.x0 || r.y1 < r.y0;
}

export function containsPoint(r: Rect, p: Point): boolean {
  return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
}

/** True when every site of `inner` is also a site of `outer`. */
export function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x0 >= outer.x0 && inner.x1 <= outer.x1 && inner.y0 >= outer.y0 && inner.y1 <= outer.y1
  );
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
}

/** Every cell of the rectangle, in reading order. */
export function rectCells(r: Rect, span: number): CellRef[] {
  const out: CellRef[] = [];
  if (rectIsEmpty(r)) return out;
  for (let y = r.y0; y <= r.y1; y++) {
    for (let x = r.x0; x <= r.x1; x++) out.push([rowOf(y, span), x]);
  }
  return out;
}

/**
 * The perimeter of a rectangle. A query window is drawn as an outline rather than a solid
 * block, so that whatever the search decides about the space inside it — a subtree taken
 * whole, a slab of the plane kept — stays visible through it.
 */
export function rectBorderCells(r: Rect, span: number): CellRef[] {
  const out: CellRef[] = [];
  if (rectIsEmpty(r)) return out;
  for (let y = r.y0; y <= r.y1; y++) {
    for (let x = r.x0; x <= r.x1; x++) {
      if (x === r.x0 || x === r.x1 || y === r.y0 || y === r.y1) out.push([rowOf(y, span), x]);
    }
  }
  return out;
}

/** "x 3..7, y 0..5" — a rectangle in prose, short enough for a narration line. */
export function rectLabel(r: Rect): string {
  return `x ${r.x0}..${r.x1}, y ${r.y0}..${r.y1}`;
}

export function squaredDistance(a: Point, b: Point): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

/** Two decimals, so "2.24" reads as a length rather than as sixteen digits of float. */
export function showDistance(squared: number): string {
  return Math.sqrt(squared).toFixed(2);
}

/** The letters, in the order the pages label their points. */
export function pointLabels(points: readonly Point[]): string[] {
  return points.map((_, i) => labelFor(i));
}

export function pointOf(points: readonly Point[], index: number): Point {
  const p = points[index];
  if (!p) throw new RangeError(`No point at index ${index}`);
  return p;
}

/**
 * A scatter in **general position**: no two points share an x, and no two share a y.
 *
 * That is not decoration. A k-d tree splits at a coordinate, and when two points share it the
 * splitting line has points on it and the picture stops being a line with a side to each of
 * its sides. With all coordinates distinct, "left of the line" and "right of the line" are
 * total, and the cell column the page paints really is the boundary.
 */
export function generalPositionPoints(seed: number, count: number, span: number): Point[] {
  const rng = createRng(seed * 7919 + 17);
  const columns = rng.shuffle(Array.from({ length: span }, (_, i) => i)).slice(0, count);
  const rows = rng.shuffle(Array.from({ length: span }, (_, i) => i)).slice(0, count);
  return columns.map((x, i) => ({ x, y: rows[i] ?? 0 }));
}

/** Distinct lattice points, no general-position condition. Used where splits are at fixed midpoints. */
export function scatterPoints(seed: number, count: number, span: number): Point[] {
  const rng = createRng(seed * 6151 + 29);
  const taken = new Set<number>();
  const out: Point[] = [];
  for (let tries = 0; tries < 4000 && out.length < count; tries++) {
    const x = rng.int(0, span - 1);
    const y = rng.int(0, span - 1);
    const key = y * span + x;
    if (taken.has(key)) continue;
    taken.add(key);
    out.push({ x, y });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Input shared by the spatial pages: how many points, and which arrangement of
// them. The arrangement is a plain number rather than a hidden seed so that the
// panel can offer it, and so that a generator which searched for an interesting
// arrangement can hand the number it found back to the reader.
// ---------------------------------------------------------------------------

export interface SpatialInput {
  points: number;
  arrangement: number;
}

export const MAX_ARRANGEMENT = 9999;

export function spatialSchema(size: { min: number; max: number; default: number }): InputSchema {
  return {
    fields: [
      {
        kind: 'int',
        key: 'points',
        label: 'Points',
        range: [size.min, size.max],
        default: size.default,
      },
      {
        kind: 'int',
        key: 'arrangement',
        label: 'Arrangement',
        range: [1, MAX_ARRANGEMENT],
        default: 1,
      },
    ],
  };
}

export function clampCount(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Arrangement numbers derived from a seed, in the order a generator should try them. */
export function arrangementCandidates(seed: number, tries: number): number[] {
  return Array.from(
    { length: tries },
    (_, i) => ((((seed * 131 + i * 17) % MAX_ARRANGEMENT) + MAX_ARRANGEMENT) % MAX_ARRANGEMENT) + 1,
  );
}
