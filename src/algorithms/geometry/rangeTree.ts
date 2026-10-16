import { plural } from '@/engine/describe';
import { gridFromCells } from '@/engine/reducers/grid';
import { createTreeSnapshot } from '@/engine/reducers/tree';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { labelFor, type Point } from './points';
import {
  MAX_ARRANGEMENT,
  PLANE,
  arrangementCandidates,
  cellOf,
  clampCount,
  containsPoint,
  generalPositionPoints,
  planeColLabels,
  planeRowLabels,
  pointOf,
  rectBorderCells,
  rectCells,
  type Rect,
} from './spatial';

const source = `function build(byX: Point[]): Node {
  if (byX.length === 1) return leaf(byX[0]);
  const mid = byX.length >> 1;
  const left = build(byX.slice(0, mid));
  const right = build(byX.slice(mid));
  const split = byX[mid - 1].x;                  // the last x on the left
  const byY = mergeByY(left.byY, right.byY);     // this subtree's points, sorted by y
  return { split, left, right, byY };
}

function query(node: Node, w: Rect, out: Point[]): void {
  if (!meetsX(node, w)) return;                  // no x of this subtree is in range
  if (coveredByX(node, w)) {                     // a canonical node: its whole x-range fits
    let i = lowerBound(node.byY, w.y0);          // one binary search into the second layer
    while (i < node.byY.length && node.byY[i].y <= w.y1) out.push(node.byY[i++]);
    return;
  }
  query(node.left, w, out);
  query(node.right, w, out);
}
`;

const MAP = 'plane';
const TREE = 'tree';
const SIZE = { min: 8, max: 10, default: 10 };

interface RangeNode {
  id: string;
  /** Indices of this subtree's points, sorted by y: the second layer. */
  byY: number[];
  /** The span of x this subtree is responsible for, both ends included. */
  x0: number;
  x1: number;
  left: number | null;
  right: number | null;
  /** The largest x on the left, which is what the node splits at. Null at a leaf. */
  split: number | null;
  /** The point itself, at a leaf. */
  leaf: number | null;
  depth: number;
}

/** The primary tree: points at the leaves in x order, each node carrying its subtree sorted by y. */
export function buildRangeTree(points: readonly Point[]): RangeNode[] {
  const nodes: RangeNode[] = [];
  const byX = points.map((_, i) => i).sort((a, b) => pointOf(points, a).x - pointOf(points, b).x);
  const build = (slice: readonly number[], depth: number): number => {
    const slot = nodes.length;
    const first = slice[0] ?? 0;
    const last = slice[slice.length - 1] ?? 0;
    nodes.push({
      id: `r${slot}`,
      byY: [...slice].sort((a, b) => pointOf(points, a).y - pointOf(points, b).y),
      x0: pointOf(points, first).x,
      x1: pointOf(points, last).x,
      left: null,
      right: null,
      split: null,
      leaf: slice.length === 1 ? first : null,
      depth,
    });
    if (slice.length > 1) {
      const mid = slice.length >> 1;
      const left = build(slice.slice(0, mid), depth + 1);
      const right = build(slice.slice(mid), depth + 1);
      const node = nodes[slot];
      if (node) {
        node.left = left;
        node.right = right;
        node.split = pointOf(points, slice[mid - 1] ?? 0).x;
      }
    }
    return slot;
  };
  if (byX.length > 0) build(byX, 0);
  return nodes;
}

function nodeAt(nodes: readonly RangeNode[], slot: number): RangeNode {
  const node = nodes[slot];
  if (!node) throw new RangeError(`No range-tree node at ${slot}`);
  return node;
}

export interface RangeTreeInput {
  points: number;
  arrangement: number;
  left: number;
  bottom: number;
  width: number;
  height: number;
}

export const rangeTreeSchema: InputSchema = {
  fields: [
    {
      kind: 'int',
      key: 'points',
      label: 'Points',
      range: [SIZE.min, SIZE.max],
      default: SIZE.default,
    },
    {
      kind: 'int',
      key: 'arrangement',
      label: 'Arrangement',
      range: [1, MAX_ARRANGEMENT],
      default: 1,
    },
    { kind: 'int', key: 'left', label: 'Window x', range: [0, PLANE - 1], default: 2 },
    { kind: 'int', key: 'bottom', label: 'Window y', range: [0, PLANE - 1], default: 2 },
    { kind: 'int', key: 'width', label: 'Window width', range: [1, PLANE], default: 6 },
    { kind: 'int', key: 'height', label: 'Window height', range: [1, PLANE], default: 6 },
  ],
};

export function rangeTreePoints(input: RangeTreeInput): Point[] {
  return generalPositionPoints(
    input.arrangement,
    clampCount(input.points, SIZE.min, SIZE.max),
    PLANE,
  );
}

export function rangeTreeWindow(input: RangeTreeInput): Rect {
  const x0 = clampCount(input.left, 0, PLANE - 1);
  const y0 = clampCount(input.bottom, 0, PLANE - 1);
  return {
    x0,
    y0,
    x1: Math.min(PLANE - 1, x0 + clampCount(input.width, 1, PLANE) - 1),
    y1: Math.min(PLANE - 1, y0 + clampCount(input.height, 1, PLANE) - 1),
  };
}

/**
 * The canonical nodes of an x-range, read straight off the tree: the maximal subtrees whose
 * whole x-span lies inside it. The generator uses this to insist on a window that needs more
 * than one of them, since a decomposition of one piece shows nothing being decomposed.
 */
function canonicalSlots(nodes: readonly RangeNode[], w: Rect): number[] {
  const out: number[] = [];
  const walk = (slot: number | null): void => {
    if (slot === null) return;
    const node = nodeAt(nodes, slot);
    if (node.x1 < w.x0 || node.x0 > w.x1) return;
    if (node.x0 >= w.x0 && node.x1 <= w.x1) {
      out.push(slot);
      return;
    }
    walk(node.left);
    walk(node.right);
  };
  if (nodes.length > 0) walk(0);
  return out;
}

export function generateRangeTreeInput(seed: number): RangeTreeInput {
  const count = SIZE.min + (Math.abs(seed) % (SIZE.max - SIZE.min + 1));
  for (const arrangement of arrangementCandidates(seed, 120)) {
    const points = generalPositionPoints(arrangement, count, PLANE);
    if (points.length !== count) continue;
    const nodes = buildRangeTree(points);
    for (let s = 0; s < 2000; s++) {
      const spot = (s * 613 + arrangement * 7) % 2000;
      const left = spot % PLANE;
      const bottom = Math.floor(spot / PLANE) % PLANE;
      const width = 4 + (Math.floor(spot / (PLANE * PLANE)) % 5);
      const height = 4 + ((Math.floor(spot / (PLANE * PLANE)) + spot) % 5);
      const candidate = { points: count, arrangement, left, bottom, width, height };
      const w = rangeTreeWindow(candidate);
      const inside = points.filter((p) => containsPoint(w, p)).length;
      const slabs = canonicalSlots(nodes, w);
      const inSlabs = slabs.reduce((total, slot) => total + nodeAt(nodes, slot).byY.length, 0);
      // Two or more slabs so the decomposition is visible, and points inside the slabs that
      // the y-range then rejects, so the second layer has something to do.
      if (inside >= 2 && slabs.length >= 2 && inSlabs > inside) return candidate;
    }
  }
  return { points: count, arrangement: 1, left: 2, bottom: 2, width: 6, height: 6 };
}

export const rangeTree = defineAlgorithm({
  id: 'range-tree',
  name: 'Range tree (2D)',
  category: 'geometry',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log² n + k)', average: 'O(log² n + k)', worst: 'O(log² n + k)' },
    space: 'O(n log n)',
  },
  tags: ['spatial', 'geometry', 'range-search', 'binary-search', 'layered'],
  source: { ts: source },
  inputSchema: rangeTreeSchema,
  generateInput: (seed) => generateRangeTreeInput(seed),
  run(input: RangeTreeInput) {
    const points = rangeTreePoints(input);
    const w = rangeTreeWindow(input);
    const n = points.length;
    const span = PLANE;
    const cells: CellValue[][] = Array.from({ length: span }, () =>
      Array.from({ length: span }, (): CellValue => null),
    );
    points.forEach((p, i) => {
      const [row, col] = cellOf(p, span);
      const line = cells[row];
      if (line) line[col] = labelFor(i);
    });
    const t = CompositeTracer.of(
      [
        {
          name: MAP,
          kind: 'grid',
          title: 'the plane',
          state: gridFromCells(cells, {
            rowLabels: planeRowLabels(span),
            colLabels: planeColLabels(span),
          }),
        },
        { name: TREE, kind: 'tree', title: 'the tree on x', state: createTreeSnapshot() },
      ],
      { weights: [2, 3] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const r = (event: EventMap['tree']): PanelEvent => ({ name: TREE, kind: 'tree', event });
    const name = (i: number): string => labelFor(i);
    const cellFor = (i: number): CellRef => cellOf(pointOf(points, i), span);

    let windowCells: CellRef[] = [];
    let dropped: CellRef[] = [];
    let slabs: CellRef[] = [];
    let here: CellRef[] = [];
    let reported: CellRef[] = [];
    let testing: CellRef[] = [];
    const paint = (): PanelEvent[] => [
      g({ type: 'highlightCell', cells: dropped, style: 'error' }),
      g({ type: 'highlightCell', cells: slabs, style: 'visited' }),
      g({ type: 'highlightCell', cells: here, style: 'active' }),
      g({ type: 'highlightCell', cells: windowCells, style: 'path' }),
      g({ type: 'highlightCell', cells: reported, style: 'found' }),
      g({ type: 'highlightCell', cells: testing, style: 'compare' }),
    ];
    const slab = (x0: number, x1: number): CellRef[] =>
      rectCells({ x0, x1, y0: 0, y1: span - 1 }, span);

    if (n === 0) {
      t.line(2).say('There are no points to store.').note('empty');
      return t.finish();
    }

    const nodes = buildRangeTree(points);
    const build: PanelEvent[] = nodes.flatMap((node, slot) => {
      const label = node.leaf === null ? String(node.split ?? '') : name(node.leaf);
      const create = r({ type: 'createNode', id: node.id, value: label });
      if (slot === 0) return [create, r({ type: 'setRoot', id: node.id })];
      const parent = nodes.findIndex((p) => p.left === slot || p.right === slot);
      const side = nodeAt(nodes, parent).left === slot ? 'left' : 'right';
      return [
        create,
        r({ type: 'setChild', parent: nodeAt(nodes, parent).id, side, child: node.id }),
      ];
    });

    t.line(1)
      .say(
        `${plural(n, 'point')}, stored twice over. The tree on x holds them at its leaves in x ` +
          'order, so every node covers a run of x. That is the first layer.',
      )
      .panels(...build, ...paint());

    const root = nodeAt(nodes, 0);
    t.line(7)
      .say(
        `And every node also keeps its own points sorted by y — the second layer. The root's ` +
          `list is ${root.byY.map(name).join(', ')}, and each child's list is half of it. ` +
          `Storing each point once per level is what costs O(n log n) space.`,
      )
      .panels(...paint());
    t.auxiliary('y at root', 'array', root.byY.map(name));

    windowCells = rectBorderCells(w, span);
    // The two layers are the page's whole claim, and they are two stretches of the run rather
    // than two steps of it: the x-descent settles which slabs can hold an answer, and only
    // then does anything read a y. The scrubber has nothing else to divide the run by.
    t.line(11)
      .say(
        `The window is x ${w.x0}..${w.x1}, y ${w.y0}..${w.y1}, outlined in teal. A scan tests ` +
          `all ${plural(n, 'point')} against it. The tree answers the x half by structure alone.`,
      )
      .phase('x layer');
    t.panels(...paint());

    const answer: number[] = [];
    const canonical: number[] = [];
    let scanned = 0;
    let visited = 0;
    const canonicalIds: string[] = [];
    const droppedIds: string[] = [];

    const descend = (slot: number | null): void => {
      if (slot === null) return;
      const node = nodeAt(nodes, slot);
      visited += 1;
      if (node.x1 < w.x0 || node.x0 > w.x1) {
        droppedIds.push(node.id);
        dropped = [...dropped, ...slab(node.x0, node.x1)];
        here = [];
        t.line(12)
          .say(
            `x ${node.x0}..${node.x1} misses the window's x range entirely, so this subtree and ` +
              `its ${plural(node.byY.length, 'point')} are dropped without a single y being read.`,
          )
          .panels(r({ type: 'highlightNode', ids: [...droppedIds], style: 'error' }), ...paint());
        return;
      }
      if (node.x0 >= w.x0 && node.x1 <= w.x1) {
        canonical.push(slot);
        canonicalIds.push(node.id);
        slabs = [...slabs, ...slab(node.x0, node.x1)];
        here = [];
        t.line(13)
          .say(
            `x ${node.x0}..${node.x1} lies wholly inside the window's x range. This node is ` +
              `canonical: every point under it has the right x — ${plural(node.byY.length, 'point')} ` +
              'settled at once, with only y left to ask about.',
          )
          .panels(r({ type: 'highlightNode', ids: [...canonicalIds], style: 'path' }), ...paint());
        return;
      }
      here = slab(node.x0, node.x1);
      t.line(18)
        .say(
          `x ${node.x0}..${node.x1} straddles the edge of the window's x range, so this node is ` +
            'split further: part of it is in, part of it is out.',
        )
        .panels(r({ type: 'visit', id: node.id }), ...paint());
      descend(node.left);
      descend(node.right);
    };

    descend(0);
    here = [];

    t.line(13)
      .say(
        `The window's x range broke into ${plural(canonical.length, 'canonical node')}. That is ` +
          'the whole first layer: whatever the answer turns out to be, it lives inside those ' +
          'few subtrees and nowhere else.',
      )
      .panels(...paint());

    let openingSlab = true;
    for (const slot of canonical) {
      const node = nodeAt(nodes, slot);
      t.auxiliary('y-list', 'array', node.byY.map(name));
      // The binary search for the first y in range: every step reads one entry of the list.
      let lo = 0;
      let hi = node.byY.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        scanned += 1;
        if (pointOf(points, node.byY[mid] ?? 0).y < w.y0) lo = mid + 1;
        else hi = mid;
      }
      here = slab(node.x0, node.x1);
      testing = [];
      t.line(14).say(
        `Inside the slab x ${node.x0}..${node.x1} the list is already in y order: ` +
          `${plural(node.byY.length, 'point')}. A binary search finds where y = ${w.y0} would ` +
          `go: position ${lo}. Nothing before it can be in the window.`,
      );
      // Only the first slab opens the second layer; the slabs after it are steps inside it.
      if (openingSlab) t.phase('y layer');
      openingSlab = false;
      t.panels(...paint());

      let taken = 0;
      for (let i = lo; i < node.byY.length; i++) {
        const index = node.byY[i] ?? 0;
        scanned += 1;
        testing = [cellFor(index)];
        const y = pointOf(points, index).y;
        if (y > w.y1) {
          t.line(15)
            .say(
              `${name(index)} is at y = ${y}, past the top of the window. The list is sorted, so ` +
                'everything after it is too: stop reading here.',
            )
            .panels(...paint());
          break;
        }
        answer.push(index);
        taken += 1;
        reported = answer.map(cellFor);
        t.line(15)
          .say(`${name(index)} is at y = ${y}, inside the window. Report it.`)
          .panels(...paint());
      }
      const missed = node.byY.length - taken;
      t.line(16)
        .say(
          `That slab gave ${plural(taken, 'point')}, and ${plural(missed, 'point')} in it went ` +
            'unread: the binary search stepped over the ones below the window, and the sort ' +
            'order ended the walk above it.',
        )
        .panels(...paint());
    }

    here = [];
    testing = [];
    reported = answer.map(cellFor);
    const sorted = [...answer].sort((a, b) => a - b);
    const inSlabs = canonical.reduce((total, slot) => total + nodeAt(nodes, slot).byY.length, 0);
    t.line(16)
      .say(
        `${plural(sorted.length, 'point')} in the window: ${sorted.map(name).join(', ') || 'none'}. ` +
          `${plural(visited, 'node')} of the tree on x were looked at, ` +
          `${plural(canonical.length, 'slab')} came out of it holding ` +
          `${plural(inSlabs, 'point')} between them, and ${plural(scanned, 'y value')} were read ` +
          `to sift those. A plain scan reads ${plural(2 * n, 'coordinate')} and always does. The ` +
          'saving here is small because ten points is small; what the structure promises is that ' +
          'the y reading grows with the answer and the logarithm, not with the number of points.',
      )
      .panels(...paint());
    t.auxiliary('cost', 'map', {
      slabs: canonical.length,
      'in slabs': inSlabs,
      'y read': scanned,
      found: sorted.length,
    });
    return t.finish();
  },
});
