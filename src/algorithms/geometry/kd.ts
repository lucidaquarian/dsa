/**
 * The k-d tree the build page and the range-query page share, and the rectangle each node
 * owns. Both pages draw the same structure, so a difference between them would be a bug in
 * one of them rather than two designs.
 *
 * The points are in general position (see `spatial.ts`), so a split at a coordinate has every
 * other point strictly to one side of it. That is what lets a node own a rectangle that stops
 * one cell short of its own splitting line, and lets the page paint the line itself as the
 * boundary it is.
 */
import type { Point } from './points';
import { pointOf, wholePlane, type Rect } from './spatial';

export type Axis = 'x' | 'y';

export interface KdNode {
  id: string;
  /** Index into the page's point list, so a node keeps the letter its point is drawn with. */
  index: number;
  axis: Axis;
  /** The coordinate the node splits at: the value of `axis` at its own point. */
  at: number;
  /** Every lattice site this node's subtree is responsible for, its own splitting line included. */
  region: Rect;
  left: number | null;
  right: number | null;
  depth: number;
  /** How many points sit in this node's subtree, itself included. */
  size: number;
}

export function axisAt(depth: number): Axis {
  return depth % 2 === 0 ? 'x' : 'y';
}

export function coordinate(p: Point, axis: Axis): number {
  return axis === 'x' ? p.x : p.y;
}

/** The child region left of, and right of, a split of `region` at `value` along `axis`. */
export function splitRegion(region: Rect, axis: Axis, value: number): [Rect, Rect] {
  if (axis === 'x') {
    return [
      { ...region, x1: value - 1 },
      { ...region, x0: value + 1 },
    ];
  }
  return [
    { ...region, y1: value - 1 },
    { ...region, y0: value + 1 },
  ];
}

/** The splitting line of a node, as the rectangle of lattice sites that lie on it. */
export function splitLine(node: KdNode): Rect {
  return node.axis === 'x'
    ? { x0: node.at, x1: node.at, y0: node.region.y0, y1: node.region.y1 }
    : { x0: node.region.x0, x1: node.region.x1, y0: node.at, y1: node.at };
}

/**
 * The tree, breadth of construction first: node 0 is the root, and a node's children are
 * indices into the same array. Built by the definition — sort the points of a region by the
 * level's axis, take the median, recurse on the two halves — and nothing else.
 */
export function buildKdTree(points: readonly Point[], span: number): KdNode[] {
  const nodes: KdNode[] = [];
  const build = (indices: readonly number[], depth: number, region: Rect): number | null => {
    if (indices.length === 0) return null;
    const axis = axisAt(depth);
    const sorted = [...indices].sort(
      (a, b) => coordinate(pointOf(points, a), axis) - coordinate(pointOf(points, b), axis),
    );
    const mid = sorted.length >> 1;
    const index = sorted[mid] ?? 0;
    const at = coordinate(pointOf(points, index), axis);
    const slot = nodes.length;
    const [leftRegion, rightRegion] = splitRegion(region, axis, at);
    nodes.push({
      id: `k${slot}`,
      index,
      axis,
      at,
      region,
      left: null,
      right: null,
      depth,
      size: sorted.length,
    });
    const left = build(sorted.slice(0, mid), depth + 1, leftRegion);
    const right = build(sorted.slice(mid + 1), depth + 1, rightRegion);
    const node = nodes[slot];
    if (node) {
      node.left = left;
      node.right = right;
    }
    return slot;
  };
  build(
    points.map((_, i) => i),
    0,
    wholePlane(span),
  );
  return nodes;
}

export function nodeAt(nodes: readonly KdNode[], slot: number): KdNode {
  const node = nodes[slot];
  if (!node) throw new RangeError(`No k-d node at ${slot}`);
  return node;
}

/** The points in a node's subtree, itself first. */
export function subtreeIndices(nodes: readonly KdNode[], slot: number | null): number[] {
  if (slot === null) return [];
  const node = nodeAt(nodes, slot);
  return [node.index, ...subtreeIndices(nodes, node.left), ...subtreeIndices(nodes, node.right)];
}
