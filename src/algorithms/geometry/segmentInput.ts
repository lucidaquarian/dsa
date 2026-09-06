import { createRng } from '@/engine/random';
import type { InputSchema } from '@/engine/registry';
import { cross, GRID, type Point } from './points';

/**
 * The x axis is finer than the y axis here, and deliberately so: the sweep needs every endpoint
 * at its own x, and eight segments means sixteen of them. Eleven columns cannot hold sixteen
 * distinct values, so x runs 0..24 and only y uses the section's shared 0..10 grid.
 */
export const X_SPAN = 24;

const MARGIN = 0.08;

/** A segment endpoint as a position in the unit square, with the y axis flipped for the screen. */
export function segPos(p: Point): { x: number; y: number } {
  const span = 1 - 2 * MARGIN;
  return { x: MARGIN + (p.x / X_SPAN) * span, y: MARGIN + ((GRID - p.y) / GRID) * span };
}

export interface SegmentInput {
  segments: number;
}

export const segmentSchema: InputSchema = {
  fields: [{ kind: 'int', key: 'segments', label: 'Segments', range: [4, 8], default: 6 }],
};

export interface Segment {
  id: string;
  /** The left endpoint. Segments are stored left to right, which is the order the sweep needs. */
  a: Point;
  b: Point;
}

export function segmentCount(input: SegmentInput): number {
  const n = Math.round(input.segments);
  return Number.isFinite(n) ? Math.min(8, Math.max(2, n)) : 6;
}

/** Do the two segments cross, strictly? Four orientation signs, all integer, no rounding. */
export function crosses(s: Segment, t: Segment): boolean {
  const d1 = cross(s.a, s.b, t.a);
  const d2 = cross(s.a, s.b, t.b);
  const d3 = cross(t.a, t.b, s.a);
  const d4 = cross(t.a, t.b, s.b);
  return d1 > 0 !== d2 > 0 && d3 > 0 !== d4 > 0 && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}

/**
 * Where they cross. The predicate above is exact; this is not, and it does not need to be — it
 * only places a dot and orders two events, never decides whether a crossing happened.
 */
export function meetingPoint(s: Segment, t: Segment): Point {
  const r = { x: s.b.x - s.a.x, y: s.b.y - s.a.y };
  const u = { x: t.b.x - t.a.x, y: t.b.y - t.a.y };
  const denom = r.x * u.y - r.y * u.x;
  if (denom === 0) return s.a;
  const q = { x: t.a.x - s.a.x, y: t.a.y - s.a.y };
  const along = (q.x * u.y - q.y * u.x) / denom;
  return { x: s.a.x + along * r.x, y: s.a.y + along * r.y };
}

/** Every crossing pair, by trying all of them. The reference the sweep is checked against. */
export function allCrossings(list: readonly Segment[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const s = list[i];
      const t = list[j];
      if (s && t && crosses(s, t)) out.push([s.id, t.id].sort().join('×'));
    }
  }
  return out.sort();
}

const LABELS = 'abcdefgh';

/**
 * Segments in general position, which is what the sweep assumes and what the generator therefore
 * guarantees: no two endpoints share an x, so the event order is total; nothing is vertical, so
 * every segment has a height at every x it spans; no endpoint lies on another segment; and no
 * two crossings share an x, so no two swaps ever coincide. The draw is also required to produce
 * between two and four crossings: none, and the sweep only shows its bookkeeping; too many, and
 * the markers collide.
 */
export function generateSegments(seed: number, count: number): Segment[] {
  const rng = createRng(seed * 977 + count);
  for (let attempt = 0; attempt < 4000; attempt++) {
    const xs = shuffled(rng, X_SPAN + 1).slice(0, count * 2);
    if (xs.length < count * 2) continue;
    const list: Segment[] = [];
    for (let i = 0; i < count; i++) {
      const x1 = xs[i * 2] ?? 0;
      const x2 = xs[i * 2 + 1] ?? 1;
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      if (right - left < 4) break;
      list.push({
        id: LABELS[i] ?? 'a',
        a: { x: left, y: rng.int(0, GRID) },
        b: { x: right, y: rng.int(0, GRID) },
      });
    }
    if (list.length !== count) continue;
    if (!generalPosition(list)) continue;
    // Two to four crossings: fewer shows no swap at all, and more puts the crossing markers
    // on top of one another, since each is a node of its own on a ten-by-twenty-four grid.
    const meets = allCrossings(list).length;
    if (meets < 2 || meets > 4) continue;
    if (!wellSpaced(list)) continue;
    return list;
  }
  return FALLBACK.slice(0, count);
}

/** A Fisher-Yates draw of the integers 0..n-1, so no two endpoints ever share an x. */
function shuffled(rng: { int: (lo: number, hi: number) => number }, n: number): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const a = out[i] ?? 0;
    const b = out[j] ?? 0;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

/**
 * No two drawn dots closer than a node is wide. This is a rendering constraint rather than a
 * geometric one — the sweep is perfectly happy with two endpoints a pixel apart — but two 32px
 * circles 10px apart read as one smudged circle with two letters in it.
 */
export function wellSpaced(list: readonly Segment[]): boolean {
  const dots = list.flatMap((s) => [segPos(s.a), segPos(s.b)]);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const s = list[i];
      const t = list[j];
      if (s && t && crosses(s, t)) dots.push(segPos(meetingPoint(s, t)));
    }
  }
  for (let i = 0; i < dots.length; i++) {
    for (let j = i + 1; j < dots.length; j++) {
      const a = dots[i];
      const b = dots[j];
      if (!a || !b) return false;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.055) return false;
    }
  }
  return true;
}

export function generalPosition(list: readonly Segment[]): boolean {
  const xs = list.flatMap((s) => [s.a.x, s.b.x]);
  if (new Set(xs).size !== xs.length) return false;
  for (const s of list) if (s.a.x === s.b.x) return false;
  // No endpoint on another segment, and no two crossings sharing an x.
  const meets: number[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      const s = list[i];
      const t = list[j];
      if (!s || !t) return false;
      if (cross(s.a, s.b, t.a) === 0 || cross(s.a, s.b, t.b) === 0) return false;
      if (j > i && crosses(s, t)) meets.push(meetingPoint(s, t).x);
    }
  }
  for (let i = 0; i < meets.length; i++) {
    for (let j = i + 1; j < meets.length; j++) {
      if (Math.abs((meets[i] ?? 0) - (meets[j] ?? 0)) < 1e-9) return false;
    }
  }
  return true;
}

/** Checked by a test: general position, and five crossings. */
const FALLBACK: Segment[] = [
  { id: 'a', a: { x: 0, y: 2 }, b: { x: 15, y: 9 } },
  { id: 'b', a: { x: 1, y: 9 }, b: { x: 17, y: 1 } },
  { id: 'c', a: { x: 3, y: 4 }, b: { x: 20, y: 7 } },
  { id: 'd', a: { x: 5, y: 0 }, b: { x: 22, y: 10 } },
  { id: 'e', a: { x: 7, y: 8 }, b: { x: 13, y: 3 } },
  { id: 'f', a: { x: 9, y: 6 }, b: { x: 24, y: 2 } },
];
