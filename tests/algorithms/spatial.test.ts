import { describe, expect, it } from 'vitest';
import {
  closestPair,
  generateClosestPairInput,
  closestPairPoints,
} from '@/algorithms/geometry/closestPair';
import {
  kdRangeQuery,
  generateRangeQueryInput,
  rangeQueryPoints,
  queryWindow,
} from '@/algorithms/geometry/kdRangeQuery';
import {
  rangeTree,
  generateRangeTreeInput,
  rangeTreePoints,
  rangeTreeWindow,
} from '@/algorithms/geometry/rangeTree';
import { kdTree, generateKdTreeInput, kdPoints, queryPoint } from '@/algorithms/trees/kdTree';
import {
  quadTree,
  generateQuadTreeInput,
  quadPoints,
  quadWindow,
  quarters,
  type QuadTreeInput,
} from '@/algorithms/trees/quadTree';
import { labelFor, type Point } from '@/algorithms/geometry/points';
import { QUAD_PLANE, type Rect } from '@/algorithms/geometry/spatial';
import type { AlgorithmMeta } from '@/engine/registry';
import type { CompositeSnapshot, GridSnapshot, Trace, TreeSnapshot } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [0, 1, 2, 3, 4];
const ALL_SEEDS = Array.from({ length: 16 }, (_, i) => i);

const final = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots.at(-1) ?? trace.initial;

/** The `cost` map every spatial page ends with, read back as plain numbers and strings. */
function cost(trace: Trace<'composite'>): Record<string, number | string> {
  const state = final(trace).auxiliary.cost?.state;
  if (state === null || typeof state !== 'object') throw new Error('no cost map');
  const out: Record<string, number | string> = {};
  for (const [key, value] of Object.entries(state)) {
    if (typeof value === 'number' || typeof value === 'string') out[key] = value;
  }
  return out;
}

function number(trace: Trace<'composite'>, key: string): number {
  const value = cost(trace)[key];
  if (typeof value !== 'number') throw new Error(`cost.${key} is not a number`);
  return value;
}

function gridPanel(trace: Trace<'composite'>, name: string): GridSnapshot {
  const panel = final(trace).panels.find((p) => p.name === name);
  if (panel?.kind !== 'grid') throw new Error(`no grid panel ${name}`);
  return panel.state;
}

function treePanel(trace: Trace<'composite'>, name: string): TreeSnapshot {
  const panel = final(trace).panels.find((p) => p.name === name);
  if (panel?.kind !== 'tree') throw new Error(`no tree panel ${name}`);
  return panel.state;
}

/** Node ids carrying a given highlight style in the final frame. */
function styled(snapshot: TreeSnapshot, style: string): string[] {
  return snapshot.highlights.find((h) => h.style === style)?.ids ?? [];
}

/** Cells carrying a given highlight style in the final frame. */
function cellsStyled(snapshot: GridSnapshot, style: string): number {
  return snapshot.highlights.find((h) => h.style === style)?.cells.length ?? 0;
}

const squared = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const nameOf = (i: number): string => labelFor(i);
const inRect = (r: Rect, p: Point): boolean =>
  p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;

// ---------------------------------------------------------------------------
// References. Each is written from the definition of the thing it checks and
// shares no code with the page: the brute-force scan for the closest pair, a
// filter over the list for a window, and a second, independently written copy
// of each search whose only job is to say how much work the definition demands.
// ---------------------------------------------------------------------------

/** The closest pair by measuring every pair, and how many measurements that takes. */
function bruteForceClosest(points: readonly Point[]): { squared: number; pairs: number } {
  let best = Number.POSITIVE_INFINITY;
  let pairs = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const a = points[i];
      const b = points[j];
      if (!a || !b) continue;
      pairs += 1;
      best = Math.min(best, squared(a, b));
    }
  }
  return { squared: best, pairs };
}

/** The divide-and-conquer method as the definition states it, counting its measurements. */
function referenceClosest(points: readonly Point[]): { squared: number; measured: number } {
  let measured = 0;
  const gap = (a: Point, b: Point): number => {
    measured += 1;
    return squared(a, b);
  };
  const recurse = (p: readonly Point[]): number => {
    if (p.length <= 1) return Number.POSITIVE_INFINITY;
    if (p.length <= 3) {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < p.length; i++) {
        for (let j = i + 1; j < p.length; j++) {
          const a = p[i];
          const b = p[j];
          if (a && b) best = Math.min(best, gap(a, b));
        }
      }
      return best;
    }
    const mid = p.length >> 1;
    const line = p[mid]?.x ?? 0;
    let best = Math.min(recurse(p.slice(0, mid)), recurse(p.slice(mid)));
    const d = Math.sqrt(best);
    const strip = p
      .filter((q) => Math.abs(q.x - line) < d)
      .slice()
      .sort((a, b) => a.y - b.y);
    for (let i = 0; i < strip.length; i++) {
      for (let j = i + 1; j < strip.length; j++) {
        const a = strip[i];
        const b = strip[j];
        if (!a || !b || b.y - a.y >= d) break;
        best = Math.min(best, gap(a, b));
      }
    }
    return best;
  };
  const byX = [...points].sort((a, b) => a.x - b.x);
  return { squared: recurse(byX), measured };
}

interface RefKdNode {
  index: number;
  axis: 'x' | 'y';
  at: number;
  left: RefKdNode | null;
  right: RefKdNode | null;
  size: number;
}

/** A k-d tree built from the definition: median on the level's axis, recurse on the halves. */
function referenceKdTree(
  points: readonly Point[],
  indices: number[],
  depth: number,
): RefKdNode | null {
  if (indices.length === 0) return null;
  const axis = depth % 2 === 0 ? 'x' : 'y';
  const read = (i: number): number => {
    const p = points[i];
    return axis === 'x' ? (p?.x ?? 0) : (p?.y ?? 0);
  };
  const sorted = [...indices].sort((a, b) => read(a) - read(b));
  const mid = sorted.length >> 1;
  const index = sorted[mid] ?? 0;
  return {
    index,
    axis,
    at: read(index),
    left: referenceKdTree(points, sorted.slice(0, mid), depth + 1),
    right: referenceKdTree(points, sorted.slice(mid + 1), depth + 1),
    size: sorted.length,
  };
}

interface NearestReport {
  nearest: number;
  measured: number;
  pruned: number;
  skipped: number;
}

/** Nearest neighbour with the pruning rule as stated: near side first, far side only if it can win. */
function referenceNearest(points: readonly Point[], q: Point): NearestReport {
  const root = referenceKdTree(
    points,
    points.map((_, i) => i),
    0,
  );
  const report: NearestReport = { nearest: -1, measured: 0, pruned: 0, skipped: 0 };
  let best = Number.POSITIVE_INFINITY;
  const walk = (node: RefKdNode | null): void => {
    if (node === null) return;
    report.measured += 1;
    const here = points[node.index];
    if (!here) return;
    const d = squared(q, here);
    if (d < best) {
      best = d;
      report.nearest = node.index;
    }
    const gap = (node.axis === 'x' ? q.x : q.y) - node.at;
    const near = gap < 0 ? node.left : node.right;
    const far = gap < 0 ? node.right : node.left;
    walk(near);
    if (far === null) return;
    if (gap * gap < best) walk(far);
    else {
      report.pruned += 1;
      report.skipped += far.size;
    }
  };
  walk(root);
  return report;
}

interface WindowReport {
  found: number[];
  tested: number;
  untested: number;
  dropped: number;
  whole: number;
}

/** The three-way region test on a k-d tree, written from the definition. */
function referenceKdWindow(points: readonly Point[], w: Rect, span: number): WindowReport {
  const report: WindowReport = { found: [], tested: 0, untested: 0, dropped: 0, whole: 0 };
  const all = (node: RefKdNode | null): number[] =>
    node === null ? [] : [node.index, ...all(node.left), ...all(node.right)];
  const walk = (node: RefKdNode | null, region: Rect): void => {
    if (node === null) return;
    const outside = region.x1 < w.x0 || region.x0 > w.x1 || region.y1 < w.y0 || region.y0 > w.y1;
    if (outside) {
      report.dropped += 1;
      report.untested += node.size;
      return;
    }
    const covered =
      region.x0 >= w.x0 && region.x1 <= w.x1 && region.y0 >= w.y0 && region.y1 <= w.y1;
    if (covered) {
      report.whole += 1;
      report.untested += node.size;
      report.found.push(...all(node));
      return;
    }
    report.tested += 1;
    const here = points[node.index];
    if (here && inRect(w, here)) report.found.push(node.index);
    const left =
      node.axis === 'x' ? { ...region, x1: node.at - 1 } : { ...region, y1: node.at - 1 };
    const right =
      node.axis === 'x' ? { ...region, x0: node.at + 1 } : { ...region, y0: node.at + 1 };
    walk(node.left, left);
    walk(node.right, right);
  };
  walk(
    referenceKdTree(
      points,
      points.map((_, i) => i),
      0,
    ),
    { x0: 0, x1: span - 1, y0: 0, y1: span - 1 },
  );
  return report;
}

interface RefRangeNode {
  x0: number;
  x1: number;
  byY: number[];
  left: RefRangeNode | null;
  right: RefRangeNode | null;
}

function referenceRangeTree(points: readonly Point[], slice: number[]): RefRangeNode {
  const x = (i: number): number => points[i]?.x ?? 0;
  const y = (i: number): number => points[i]?.y ?? 0;
  const node: RefRangeNode = {
    x0: x(slice[0] ?? 0),
    x1: x(slice[slice.length - 1] ?? 0),
    byY: [...slice].sort((a, b) => y(a) - y(b)),
    left: null,
    right: null,
  };
  if (slice.length > 1) {
    const mid = slice.length >> 1;
    node.left = referenceRangeTree(points, slice.slice(0, mid));
    node.right = referenceRangeTree(points, slice.slice(mid));
  }
  return node;
}

/** Canonical decomposition on x, then a binary search and a walk on y, counting y values read. */
function referenceRangeQuery(
  points: readonly Point[],
  w: Rect,
): { found: number[]; slabs: number; read: number; visited: number } {
  const y = (i: number): number => points[i]?.y ?? 0;
  const root = referenceRangeTree(
    points,
    points.map((_, i) => i).sort((a, b) => (points[a]?.x ?? 0) - (points[b]?.x ?? 0)),
  );
  const canonical: RefRangeNode[] = [];
  let visited = 0;
  const descend = (node: RefRangeNode | null): void => {
    if (node === null) return;
    visited += 1;
    if (node.x1 < w.x0 || node.x0 > w.x1) return;
    if (node.x0 >= w.x0 && node.x1 <= w.x1) {
      canonical.push(node);
      return;
    }
    descend(node.left);
    descend(node.right);
  };
  descend(root);
  const found: number[] = [];
  let read = 0;
  for (const node of canonical) {
    let lo = 0;
    let hi = node.byY.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      read += 1;
      if (y(node.byY[mid] ?? 0) < w.y0) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < node.byY.length; i++) {
      read += 1;
      const index = node.byY[i] ?? 0;
      if (y(index) > w.y1) break;
      found.push(index);
    }
  }
  return { found, slabs: canonical.length, read, visited };
}

interface RefQuadNode {
  region: Rect;
  children: RefQuadNode[] | null;
  point: number | null;
}

/** A quad tree built by inserting one point at a time, splitting a square that already holds one. */
function referenceQuadTree(points: readonly Point[], span: number): RefQuadNode {
  const root: RefQuadNode = {
    region: { x0: 0, x1: span - 1, y0: 0, y1: span - 1 },
    children: null,
    point: null,
  };
  const quadrantFor = (node: RefQuadNode, p: Point): RefQuadNode => {
    const kids = node.children ?? [];
    return kids.find((child) => inRect(child.region, p)) ?? kids[0] ?? node;
  };
  const insert = (node: RefQuadNode, index: number): void => {
    const p = points[index];
    if (!p) return;
    if (node.children === null) {
      if (node.point === null) {
        node.point = index;
        return;
      }
      const held = node.point;
      node.point = null;
      node.children = quarters(node.region).map((region) => ({
        region,
        children: null,
        point: null,
      }));
      const heldPoint = points[held];
      if (heldPoint) insert(quadrantFor(node, heldPoint), held);
      insert(quadrantFor(node, p), index);
      return;
    }
    insert(quadrantFor(node, p), index);
  };
  points.forEach((_, index) => {
    insert(root, index);
  });
  return root;
}

function referenceQuadWindow(
  points: readonly Point[],
  w: Rect,
  span: number,
): { found: number[]; tested: number; untested: number; dropped: number; visited: number } {
  const root = referenceQuadTree(points, span);
  const under = (node: RefQuadNode): number[] =>
    node.children === null
      ? node.point === null
        ? []
        : [node.point]
      : node.children.flatMap(under);
  const found: number[] = [];
  let tested = 0;
  let untested = 0;
  let dropped = 0;
  let visited = 0;
  const walk = (node: RefQuadNode): void => {
    visited += 1;
    const r = node.region;
    if (r.x1 < w.x0 || r.x0 > w.x1 || r.y1 < w.y0 || r.y0 > w.y1) {
      dropped += 1;
      untested += under(node).length;
      return;
    }
    if (r.x0 >= w.x0 && r.x1 <= w.x1 && r.y0 >= w.y0 && r.y1 <= w.y1) {
      const inside = under(node);
      untested += inside.length;
      found.push(...inside);
      return;
    }
    if (node.children === null) {
      if (node.point === null) return;
      tested += 1;
      const p = points[node.point];
      if (p && inRect(w, p)) found.push(node.point);
      return;
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return { found, tested, untested, dropped, visited };
}

/**
 * Insertion as the definition states it, reporting how many subdivisions each arriving point
 * costs. The cut is worked out here rather than taken from the page: a quadrant is a quarter of
 * the square, so the cut falls at the middle of it and never between the two points. One split
 * therefore separates them only when they sit either side of that middle; when they do not, the
 * quadrant they share holds two points again and splits in turn.
 */
function splitsPerInsertion(points: readonly Point[], span: number): number[] {
  interface Square {
    region: Rect;
    children: Square[] | null;
    point: number | null;
  }
  const quartersOf = (r: Rect): Rect[] => {
    const mx = (r.x0 + r.x1 + 1) / 2;
    const my = (r.y0 + r.y1 + 1) / 2;
    return [
      { x0: r.x0, x1: mx - 1, y0: my, y1: r.y1 },
      { x0: mx, x1: r.x1, y0: my, y1: r.y1 },
      { x0: r.x0, x1: mx - 1, y0: r.y0, y1: my - 1 },
      { x0: mx, x1: r.x1, y0: r.y0, y1: my - 1 },
    ];
  };
  const root: Square = {
    region: { x0: 0, x1: span - 1, y0: 0, y1: span - 1 },
    children: null,
    point: null,
  };
  let splits = 0;
  const insert = (node: Square, index: number): void => {
    const p = points[index];
    if (!p) return;
    if (node.children !== null) {
      const next = node.children.find((child) => inRect(child.region, p));
      if (next) insert(next, index);
      return;
    }
    if (node.point === null) {
      node.point = index;
      return;
    }
    const held = node.point;
    node.point = null;
    node.children = quartersOf(node.region).map((region) => ({
      region,
      children: null,
      point: null,
    }));
    splits += 1;
    // Both points are re-inserted from the square that just split, so a shared quadrant walks
    // straight back into the branch above and splits again.
    insert(node, held);
    insert(node, index);
  };
  return points.map((_, index) => {
    const before = splits;
    insert(root, index);
    return splits - before;
  });
}

/** The displayed line each split is narrated on: `subdivide(node)`. */
const SPLIT_LINE = 6;
/** And the line the opening narration sits on: the signature of `insert`. */
const OPENING_LINE = 1;

/** Every page here is a composite of a map of the plane and the structure indexing it. */
const PAGES: AlgorithmMeta[] = [closestPair, kdTree, kdRangeQuery, rangeTree, quadTree];

describe('spatial pages, in common', () => {
  it('reference only real, executable source lines and are deterministic', () => {
    for (const page of PAGES) {
      for (const seed of SEEDS) {
        const input = page.generateInput(seed);
        const trace = page.run(input);
        expectValidLineReferences(page, trace);
        expect(page.run(input), `${page.id} seed ${seed}`).toEqual(trace);
      }
    }
  });

  it('draw the points on the map, one letter per point', () => {
    const counts: Record<string, number> = {
      'closest-pair': closestPairPoints(generateClosestPairInput(2)).length,
      'kd-tree': kdPoints(generateKdTreeInput(2)).length,
      'kd-range-query': rangeQueryPoints(generateRangeQueryInput(2)).length,
      'range-tree': rangeTreePoints(generateRangeTreeInput(2)).length,
      'quad-tree': quadPoints(generateQuadTreeInput(2)).length,
    };
    for (const page of PAGES) {
      const trace = page.run(page.generateInput(2)) as Trace<'composite'>;
      const map = gridPanel(trace, 'plane');
      const letters = map.cells.flat().filter((c) => typeof c === 'string' && /^[A-Z]$/.test(c));
      expect(letters.length, page.id).toBe(counts[page.id]);
    }
  });
});

describe('Closest pair of points', () => {
  it('finds the pair an every-pair scan finds', () => {
    for (const seed of SEEDS) {
      const input = generateClosestPairInput(seed);
      const points = closestPairPoints(input);
      const trace = closestPair.run(input);
      const truth = bruteForceClosest(points);
      expect(cost(trace).gap, `seed ${seed}`).toBe(Math.sqrt(truth.squared).toFixed(2));
      const [a, b] = String(cost(trace).closest).split('–');
      const first = points.findIndex((_, i) => nameOf(i) === a);
      const second = points.findIndex((_, i) => nameOf(i) === b);
      const pa = points[first];
      const pb = points[second];
      expect(pa && pb ? squared(pa, pb) : -1, `seed ${seed}`).toBe(truth.squared);
    }
  });

  it('measures exactly the pairs the method calls for, and fewer than every pair', () => {
    for (const seed of ALL_SEEDS) {
      const input = generateClosestPairInput(seed);
      const points = closestPairPoints(input);
      const trace = closestPair.run(input);
      const reference = referenceClosest(points);
      expect(number(trace, 'measured'), `seed ${seed}`).toBe(reference.measured);
      expect(number(trace, 'measured'), `seed ${seed}`).toBeLessThan(number(trace, 'every pair'));
      expect(number(trace, 'every pair')).toBe((points.length * (points.length - 1)) / 2);
    }
  });

  it('reaches the case it exists for: the answer crosses the dividing line, on every seed', () => {
    for (const seed of ALL_SEEDS) {
      const points = closestPairPoints(generateClosestPairInput(seed));
      const xs = points.map((p) => p.x).sort((a, b) => a - b);
      const line = xs[xs.length >> 1] ?? 0;
      const truth = bruteForceClosest(points);
      const atTheMinimum = points
        .flatMap((a, i) => points.slice(i + 1).map((b) => [a, b] as const))
        .filter(([a, b]) => squared(a, b) === truth.squared);
      // One closest pair, not two: with a tie, which of them the page reports depends on the
      // order it measures in, and the closing narration would be about the wrong one.
      expect(atTheMinimum.length, `seed ${seed} has a tie for closest`).toBe(1);
      const pair = atTheMinimum[0];
      expect(pair, `seed ${seed}`).toBeDefined();
      const left = (pair?.[0].x ?? 0) < line;
      const right = (pair?.[1].x ?? 0) < line;
      expect(left === right, `seed ${seed} has its answer inside one half`).toBe(false);
      const trace = closestPair.run(generateClosestPairInput(seed));
      const messages = trace.events.flatMap((e) => (e.message ? [e.message] : []));
      expect(messages.at(-1), `seed ${seed}`).toContain('straddles the top-level dividing line');
    }
  });

  it('builds a recursion tree and leaves the answer marked on the map', () => {
    const trace = closestPair.run(generateClosestPairInput(3));
    const calls = treePanel(trace, 'calls');
    expect(Object.keys(calls.nodes).length).toBeGreaterThan(1);
    expect(calls.visited.length).toBe(Object.keys(calls.nodes).length);
    // Two cells in `found` and nothing left lit in `compare`: the pair, and no stale probe.
    expect(cellsStyled(gridPanel(trace, 'plane'), 'found')).toBe(2);
    expect(cellsStyled(gridPanel(trace, 'plane'), 'compare')).toBe(0);
  });

  it('handles a set too small to have a pair', () => {
    const trace = closestPair.run({ points: 6, arrangement: 1 });
    expect(trace.events.length).toBeGreaterThan(0);
  });
});

describe('K-d tree (2D points)', () => {
  it('finds the point a linear scan finds nearest', () => {
    for (const seed of SEEDS) {
      const input = generateKdTreeInput(seed);
      const points = kdPoints(input);
      const q = queryPoint(input);
      const distances = points.map((p) => squared(q, p));
      const best = Math.min(...distances);
      const trace = kdTree.run(input);
      const reported = String(cost(trace).nearest);
      const index = points.findIndex((_, i) => nameOf(i) === reported);
      expect(distances[index], `seed ${seed}`).toBe(best);
    }
  });

  it('measures exactly what the pruning rule allows, and prunes on every seed', () => {
    for (const seed of ALL_SEEDS) {
      const input = generateKdTreeInput(seed);
      const points = kdPoints(input);
      const reference = referenceNearest(points, queryPoint(input));
      const trace = kdTree.run(input);
      expect(number(trace, 'measured'), `seed ${seed}`).toBe(reference.measured);
      expect(number(trace, 'skipped'), `seed ${seed}`).toBe(reference.skipped);
      expect(reference.pruned, `seed ${seed} prunes nothing`).toBeGreaterThanOrEqual(1);
      // Every point is either measured or inside a subtree that was dropped whole.
      expect(number(trace, 'measured') + number(trace, 'skipped'), `seed ${seed}`).toBe(
        points.length,
      );
      expect(number(trace, 'measured'), `seed ${seed}`).toBeLessThan(points.length);
    }
  });

  it('draws every split as a line on the map and every node in the tree', () => {
    const input = generateKdTreeInput(4);
    const points = kdPoints(input);
    const trace = kdTree.run(input);
    expect(Object.keys(treePanel(trace, 'tree').nodes).length).toBe(points.length);
    // Grey cells are the splitting lines: one per node that has something to split.
    expect(cellsStyled(gridPanel(trace, 'plane'), 'muted')).toBeGreaterThan(0);
    // The query and its answer stay marked, and no probe is left lit.
    expect(cellsStyled(gridPanel(trace, 'plane'), 'found')).toBe(2);
    expect(cellsStyled(gridPanel(trace, 'plane'), 'compare')).toBe(0);
  });
});

describe('K-d tree range query', () => {
  it('reports exactly the points a filter over the list reports', () => {
    for (const seed of SEEDS) {
      const input = generateRangeQueryInput(seed);
      const points = rangeQueryPoints(input);
      const w = queryWindow(input);
      const truth = points.filter((p) => inRect(w, p)).length;
      const trace = kdRangeQuery.run(input);
      expect(number(trace, 'in window'), `seed ${seed}`).toBe(truth);
      expect(cellsStyled(gridPanel(trace, 'plane'), 'found'), `seed ${seed}`).toBe(truth);
    }
  });

  it('tests exactly the points the region rule leaves, and drops whole subtrees on every seed', () => {
    for (const seed of ALL_SEEDS) {
      const input = generateRangeQueryInput(seed);
      const points = rangeQueryPoints(input);
      const w = queryWindow(input);
      const reference = referenceKdWindow(points, w, 12);
      const trace = kdRangeQuery.run(input);
      expect(number(trace, 'tested'), `seed ${seed}`).toBe(reference.tested);
      expect(number(trace, 'untested'), `seed ${seed}`).toBe(reference.untested);
      expect(number(trace, 'in window'), `seed ${seed}`).toBe(reference.found.length);
      expect(number(trace, 'tested') + number(trace, 'untested'), `seed ${seed}`).toBe(
        points.length,
      );
      expect(number(trace, 'tested'), `seed ${seed}`).toBeLessThan(points.length);
      // Both shortcuts have to fire, or the page shows a walk to every leaf.
      const tree = treePanel(trace, 'tree');
      expect(styled(tree, 'error').length, `seed ${seed} drops nothing`).toBe(reference.dropped);
      expect(styled(tree, 'error').length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      expect(styled(tree, 'path').length, `seed ${seed} reports nothing wholesale`).toBe(
        reference.whole,
      );
      expect(styled(tree, 'path').length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Range tree (2D)', () => {
  it('reports exactly the points a filter over the list reports', () => {
    for (const seed of SEEDS) {
      const input = generateRangeTreeInput(seed);
      const points = rangeTreePoints(input);
      const w = rangeTreeWindow(input);
      const truth = points.filter((p) => inRect(w, p)).length;
      const trace = rangeTree.run(input);
      expect(number(trace, 'found'), `seed ${seed}`).toBe(truth);
      expect(cellsStyled(gridPanel(trace, 'plane'), 'found'), `seed ${seed}`).toBe(truth);
    }
  });

  it('reads exactly the y values the two layers call for, and never the whole slab', () => {
    for (const seed of ALL_SEEDS) {
      const input = generateRangeTreeInput(seed);
      const points = rangeTreePoints(input);
      const w = rangeTreeWindow(input);
      const reference = referenceRangeQuery(points, w);
      const trace = rangeTree.run(input);
      expect(number(trace, 'y read'), `seed ${seed}`).toBe(reference.read);
      expect(number(trace, 'slabs'), `seed ${seed}`).toBe(reference.slabs);
      expect(number(trace, 'found'), `seed ${seed}`).toBe(reference.found.length);
      // The decomposition has to have more than one piece, or it is not a decomposition.
      expect(number(trace, 'slabs'), `seed ${seed}`).toBeGreaterThanOrEqual(2);
      // At most two canonical nodes per level of a tree over n leaves.
      expect(number(trace, 'slabs'), `seed ${seed}`).toBeLessThanOrEqual(
        2 * Math.ceil(Math.log2(points.length) + 1),
      );
      // And the second layer has to be doing something: some point in a slab goes unread.
      expect(number(trace, 'in slabs'), `seed ${seed}`).toBeGreaterThan(number(trace, 'found'));
    }
  });
});

describe('Quad tree (2D)', () => {
  it('reports exactly the points a filter over the list reports', () => {
    for (const seed of SEEDS) {
      const input = generateQuadTreeInput(seed);
      const points = quadPoints(input);
      const w = quadWindow(input);
      const truth = points.filter((p) => inRect(w, p)).length;
      const trace = quadTree.run(input);
      expect(number(trace, 'in box'), `seed ${seed}`).toBe(truth);
    }
  });

  it('subdivides more than once on every seed, and stores each point in its own square', () => {
    for (const seed of ALL_SEEDS) {
      const points = quadPoints(generateQuadTreeInput(seed));
      const root = referenceQuadTree(points, QUAD_PLANE);
      const depths: number[] = [];
      const walk = (node: RefQuadNode, depth: number): void => {
        depths.push(depth);
        for (const child of node.children ?? []) walk(child, depth + 1);
      };
      walk(root, 0);
      // The generator insists on a quadrant that splits inside a quadrant that splits, so the
      // page shows subdivision rather than one cut across the middle.
      expect(Math.max(...depths), `seed ${seed} never subdivides twice`).toBeGreaterThanOrEqual(3);
      const held: number[] = [];
      const gather = (node: RefQuadNode): void => {
        if (node.children === null) {
          if (node.point !== null) held.push(node.point);
          return;
        }
        for (const child of node.children) gather(child);
      };
      gather(root);
      expect(
        [...held].sort((a, b) => a - b),
        `seed ${seed}`,
      ).toEqual(points.map((_, i) => i));
    }
  });

  it('splits again when both points land in the same quadrant, and says so up front', () => {
    // The opening narration used to say the square "splits into four and the two go to different
    // quarters". It does not: the cut falls at the middle of the square, never between the two
    // points, so a single split separates them only when they happen to sit either side of that
    // middle. The two halves here are that fact counted from the definition, and the sentence.
    const cases: { label: string; input: QuadTreeInput }[] = [
      // Measured, not assumed: of the generated seeds, 1 and 4 separate every pair in one cut and
      // never reach the case at all, while seed 9 spends two splits on D. The hand-made
      // arrangement puts two points a single square apart, where one arrival costs three.
      { label: 'seed 9', input: generateQuadTreeInput(9) },
      {
        label: 'arrangement 10',
        input: { points: 6, arrangement: 10, left: 0, bottom: 0, size: 4 },
      },
    ];
    for (const { label, input } of cases) {
      const points = quadPoints(input);
      const trace = quadTree.run(input);
      const truth = splitsPerInsertion(points, QUAD_PLANE);
      // Every split step names the point that arrived, so the page's own steps can be tallied per
      // point and set against the number of splits the definition demands for it.
      const counted = points.map(() => 0);
      for (const event of trace.events) {
        if (event.line !== SPLIT_LINE || event.message === undefined) continue;
        const who = /^(\w+) wants the square/.exec(event.message)?.[1];
        const index = points.findIndex((_, i) => nameOf(i) === who);
        expect(index, `${label}: ${event.message}`).toBeGreaterThanOrEqual(0);
        counted[index] = (counted[index] ?? 0) + 1;
      }
      expect(counted, `quad-tree ${label}`).toEqual(truth);
      const cascade = Math.max(...truth);
      const witness = nameOf(truth.indexOf(cascade));
      expect(
        cascade,
        `quad-tree ${label} never makes one arrival split twice`,
      ).toBeGreaterThanOrEqual(2);

      // This half can only be held at the wording, because the claim is prose and no computed
      // value moves when it comes back. It sits next to the count above, which refutes it.
      const opening = trace.events.find(
        (event) => event.line === OPENING_LINE && event.message !== undefined,
      )?.message;
      expect(opening, `quad-tree ${label} opens with nothing`).toBeDefined();
      const said = opening ?? '';
      const lie =
        `quad-tree ${label} says one split sends the two points apart, but ${witness} arriving ` +
        `takes ${cascade} splits`;
      expect(said, lie).not.toMatch(/different quart|different quadrant|the two go to/i);
      // And the mechanism that replaces it has to be stated: both points re-inserted, and the
      // square they share splitting again.
      expect(said, `quad-tree ${label} does not say both points are re-inserted`).toMatch(
        /re-inserted/,
      );
      expect(said, `quad-tree ${label} does not say a shared quadrant splits again`).toMatch(
        /same (one|quadrant|square)[^.]*splits again/,
      );
    }
  });

  it('tests only the points the quadrant rule leaves, and drops quadrants whole', () => {
    for (const seed of ALL_SEEDS) {
      const input = generateQuadTreeInput(seed);
      const points = quadPoints(input);
      const w = quadWindow(input);
      const reference = referenceQuadWindow(points, w, QUAD_PLANE);
      const trace = quadTree.run(input);
      expect(number(trace, 'tested'), `seed ${seed}`).toBe(reference.tested);
      expect(number(trace, 'untested'), `seed ${seed}`).toBe(reference.untested);
      expect(number(trace, 'in box'), `seed ${seed}`).toBe(reference.found.length);
      expect(number(trace, 'tested') + number(trace, 'untested'), `seed ${seed}`).toBe(
        points.length,
      );
      expect(number(trace, 'tested'), `seed ${seed}`).toBeLessThan(points.length);
      expect(reference.dropped, `seed ${seed} drops nothing`).toBeGreaterThanOrEqual(2);
    }
  });
});
