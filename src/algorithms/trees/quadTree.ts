import { plural } from '@/engine/describe';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { gridFromCells } from '@/engine/reducers/grid';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { labelFor, type Point } from '../geometry/points';
import {
  MAX_ARRANGEMENT,
  QUAD_PLANE,
  arrangementCandidates,
  cellOf,
  clampCount,
  containsPoint,
  containsRect,
  planeColLabels,
  planeRowLabels,
  pointOf,
  rectBorderCells,
  rectCells,
  rectLabel,
  rectsOverlap,
  scatterPoints,
  wholePlane,
  type Rect,
} from '../geometry/spatial';

const source = `function insert(node: Node, p: Point): void {
  if (node.children === null) {                  // a leaf
    if (node.point === null) { node.point = p; return; }
    const held = node.point;                     // two points in one square: split it
    node.point = null;
    subdivide(node);                             // four quadrants, a quarter of the area each
    insert(quadrantFor(node, held), held);
    insert(quadrantFor(node, p), p);
    return;
  }
  insert(quadrantFor(node, p), p);
}

function inBox(node: Node, w: Rect, out: Point[]): void {
  if (!overlaps(node.region, w)) return;         // this quadrant is nowhere near the box
  if (covers(w, node.region)) { out.push(...allUnder(node)); return; }
  if (node.children === null) {
    if (node.point !== null && inside(w, node.point)) out.push(node.point);
    return;
  }
  for (const child of node.children) inBox(child, w, out);
}
`;

const MAP = 'plane';
const TREE = 'tree';
const SIZE = { min: 5, max: 7, default: 6 };
/** North-west, north-east, south-west, south-east: the order children are drawn in. */
const QUADRANTS = ['NW', 'NE', 'SW', 'SE'] as const;

interface QuadNode {
  id: string;
  region: Rect;
  /** NW, NE, SW, SE, or null at a leaf. */
  children: [number, number, number, number] | null;
  point: number | null;
  depth: number;
}

function nodeAt(nodes: readonly QuadNode[], slot: number): QuadNode {
  const node = nodes[slot];
  if (!node) throw new RangeError(`No quad node at ${slot}`);
  return node;
}

/** The four quadrants of a square region, in NW, NE, SW, SE order. */
export function quarters(region: Rect): [Rect, Rect, Rect, Rect] {
  const mx = (region.x0 + region.x1 + 1) / 2;
  const my = (region.y0 + region.y1 + 1) / 2;
  return [
    { x0: region.x0, x1: mx - 1, y0: my, y1: region.y1 },
    { x0: mx, x1: region.x1, y0: my, y1: region.y1 },
    { x0: region.x0, x1: mx - 1, y0: region.y0, y1: my - 1 },
    { x0: mx, x1: region.x1, y0: region.y0, y1: my - 1 },
  ];
}

/**
 * The tree the page builds, built once in silence so that every node's drawn position is known
 * before the first of them appears. A graph node's position is fixed when it is added, so a
 * layout that only settles at the end has to be computed at the start.
 */
export function buildQuadTree(points: readonly Point[], span: number): QuadNode[] {
  const nodes: QuadNode[] = [
    { id: 'q0', region: wholePlane(span), children: null, point: null, depth: 0 },
  ];
  const subdivide = (slot: number): [number, number, number, number] => {
    const node = nodeAt(nodes, slot);
    const kids = quarters(node.region).map((region) => {
      nodes.push({
        id: `q${nodes.length}`,
        region,
        children: null,
        point: null,
        depth: node.depth + 1,
      });
      return nodes.length - 1;
    });
    const four: [number, number, number, number] = [
      kids[0] ?? 0,
      kids[1] ?? 0,
      kids[2] ?? 0,
      kids[3] ?? 0,
    ];
    node.children = four;
    return four;
  };
  const quadrantFor = (slot: number, p: Point): number => {
    const kids = nodeAt(nodes, slot).children;
    if (kids === null) return slot;
    const found = kids.find((child) => containsPoint(nodeAt(nodes, child).region, p));
    return found ?? kids[0];
  };
  const insert = (slot: number, index: number): void => {
    const node = nodeAt(nodes, slot);
    if (node.children === null) {
      if (node.point === null) {
        node.point = index;
        return;
      }
      const held = node.point;
      node.point = null;
      subdivide(slot);
      insert(quadrantFor(slot, pointOf(points, held)), held);
      insert(quadrantFor(slot, pointOf(points, index)), index);
      return;
    }
    insert(quadrantFor(slot, pointOf(points, index)), index);
  };
  points.forEach((_, index) => {
    insert(0, index);
  });
  return nodes;
}

export function maxDepth(nodes: readonly QuadNode[]): number {
  return Math.max(0, ...nodes.map((node) => node.depth));
}

/** Every point under a node, itself included. */
function pointsUnder(nodes: readonly QuadNode[], slot: number): number[] {
  const node = nodeAt(nodes, slot);
  if (node.children === null) return node.point === null ? [] : [node.point];
  return node.children.flatMap((child) => pointsUnder(nodes, child));
}

export interface QuadTreeInput {
  points: number;
  arrangement: number;
  left: number;
  bottom: number;
  size: number;
}

export const quadTreeSchema: InputSchema = {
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
    { kind: 'int', key: 'left', label: 'Box x', range: [0, QUAD_PLANE - 1], default: 0 },
    { kind: 'int', key: 'bottom', label: 'Box y', range: [0, QUAD_PLANE - 1], default: 0 },
    { kind: 'int', key: 'size', label: 'Box size', range: [2, QUAD_PLANE], default: 4 },
  ],
};

export function quadPoints(input: QuadTreeInput): Point[] {
  return scatterPoints(input.arrangement, clampCount(input.points, SIZE.min, SIZE.max), QUAD_PLANE);
}

export function quadWindow(input: QuadTreeInput): Rect {
  const x0 = clampCount(input.left, 0, QUAD_PLANE - 1);
  const y0 = clampCount(input.bottom, 0, QUAD_PLANE - 1);
  const side = clampCount(input.size, 2, QUAD_PLANE);
  return {
    x0,
    y0,
    x1: Math.min(QUAD_PLANE - 1, x0 + side - 1),
    y1: Math.min(QUAD_PLANE - 1, y0 + side - 1),
  };
}

export function generateQuadTreeInput(seed: number): QuadTreeInput {
  const count = SIZE.min + (Math.abs(seed) % (SIZE.max - SIZE.min + 1));
  for (const arrangement of arrangementCandidates(seed, 200)) {
    const points = scatterPoints(arrangement, count, QUAD_PLANE);
    if (points.length !== count) continue;
    const nodes = buildQuadTree(points, QUAD_PLANE);
    // A quadrant that split, inside a quadrant that split: without it the page shows one
    // subdivision and calls it a quad tree.
    if (maxDepth(nodes) < 3) continue;
    for (let s = 0; s < 400; s++) {
      const spot = (s * 53 + arrangement) % 400;
      const candidate = {
        points: count,
        arrangement,
        left: spot % QUAD_PLANE,
        bottom: Math.floor(spot / QUAD_PLANE) % QUAD_PLANE,
        size: 3 + (Math.floor(spot / (QUAD_PLANE * QUAD_PLANE)) % 4),
      };
      const w = quadWindow(candidate);
      const inside = points.filter((p) => containsPoint(w, p)).length;
      const missed = nodes.filter((node) => !rectsOverlap(node.region, w));
      // One of the dropped quadrants has to be carrying real points, or "dropped whole" is a
      // claim about empty space and shows nothing.
      const meaty = missed.some((node) => pointsUnder(nodes, nodes.indexOf(node)).length >= 2);
      if (inside >= 2 && inside < count && missed.length >= 2 && meaty) return candidate;
    }
  }
  return { points: count, arrangement: 1, left: 0, bottom: 0, size: 4 };
}

export const quadTree = defineAlgorithm({
  id: 'quad-tree',
  name: 'Quad tree (2D)',
  category: 'tree',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['spatial', 'geometry', 'subdivision', 'range-search', 'pruning'],
  source: { ts: source },
  inputSchema: quadTreeSchema,
  generateInput: (seed) => generateQuadTreeInput(seed),
  run(input: QuadTreeInput) {
    const points = quadPoints(input);
    const w = quadWindow(input);
    const n = points.length;
    const span = QUAD_PLANE;
    const cells: CellValue[][] = Array.from({ length: span }, () =>
      Array.from({ length: span }, (): CellValue => null),
    );
    points.forEach((p, i) => {
      const [row, col] = cellOf(p, span);
      const line = cells[row];
      if (line) line[col] = labelFor(i);
    });

    const nodes = buildQuadTree(points, span);
    const deepest = maxDepth(nodes);

    // Positions: leaves take equal slots left to right, a parent sits over the middle of its
    // children, and depth sets the row. Fixed before anything is drawn, because a graph node
    // cannot be moved once it has been added.
    const place = new Map<string, { x: number; y: number }>();
    let slot = 0;
    const layout = (index: number): number => {
      const node = nodeAt(nodes, index);
      const kids = node.children;
      const x =
        kids === null
          ? slot++
          : kids.map((child) => layout(child)).reduce((a, b) => a + b, 0) / kids.length;
      place.set(node.id, { x, y: node.depth });
      return x;
    };
    layout(0);
    const widest = Math.max(1, slot - 1);
    const unit = (id: string): { x: number; y: number } => {
      const at = place.get(id) ?? { x: 0, y: 0 };
      return {
        x: 0.08 + (0.84 * at.x) / widest,
        y: deepest === 0 ? 0.5 : 0.1 + (0.8 * at.y) / deepest,
      };
    };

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
        {
          name: TREE,
          kind: 'graph',
          title: 'the quad tree',
          state: createGraphSnapshot({ directed: true, weighted: false, nodes: [], edges: [] }),
        },
      ],
      // Stacked rather than side by side: a quad tree of eight points has a dozen leaves, and
      // half the width of the canvas puts them closer together than their own diameter.
      { direction: 'column', weights: [1, 1] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const q = (event: EventMap['graph']): PanelEvent => ({ name: TREE, kind: 'graph', event });
    const name = (i: number): string => labelFor(i);

    let dropped: CellRef[] = [];
    let cuts: CellRef[] = [];
    let here: CellRef[] = [];
    let fresh: CellRef[] = [];
    let windowCells: CellRef[] = [];
    let reported: CellRef[] = [];
    let testing: CellRef[] = [];
    const paint = (): PanelEvent[] => [
      g({ type: 'highlightCell', cells: dropped, style: 'error' }),
      g({ type: 'highlightCell', cells: cuts, style: 'muted' }),
      g({ type: 'highlightCell', cells: here, style: 'active' }),
      g({ type: 'highlightCell', cells: fresh, style: 'swap' }),
      g({ type: 'highlightCell', cells: windowCells, style: 'path' }),
      g({ type: 'highlightCell', cells: reported, style: 'found' }),
      g({ type: 'highlightCell', cells: testing, style: 'compare' }),
    ];

    /**
     * The cut that divides a region into quadrants, drawn as the column and the row that start
     * the upper half. The cut itself runs along the left edge of that column and the lower edge
     * of that row; a grid has no room between cells to draw a line in.
     */
    const crossOf = (region: Rect): CellRef[] => {
      const mx = (region.x0 + region.x1 + 1) / 2;
      const my = (region.y0 + region.y1 + 1) / 2;
      return [
        ...rectCells({ x0: mx, x1: mx, y0: region.y0, y1: region.y1 }, span),
        ...rectCells({ x0: region.x0, x1: region.x1, y0: my, y1: my }, span),
      ];
    };

    if (n === 0) {
      t.line(3).say('There are no points to store.').note('empty');
      return t.finish();
    }

    /**
     * A node is labelled with the side of the square it covers — the one thing about it that is
     * true from the moment it exists, since a graph node's label cannot be changed afterwards.
     * Which point a leaf ends up holding is a meta label, set when the point lands there.
     */
    const sideOf = (index: number): number => {
      const region = nodeAt(nodes, index).region;
      return region.x1 - region.x0 + 1;
    };
    /**
     * A square is named by its side, or by the point it ends up holding. The tree is built in
     * silence first, so a leaf's final tenant is known before the node is drawn, and a graph
     * node's label cannot be changed once it is added.
     */
    const labelOf = (index: number): string => {
      const node = nodeAt(nodes, index);
      return node.children === null && node.point !== null
        ? name(node.point)
        : String(sideOf(index));
    };

    t.line(1)
      .say(
        `${plural(n, 'point')} to store, and one square holding all of them. A quad tree keeps ` +
          'at most one point per square: when a second one arrives, the square splits into four ' +
          'and both points are re-inserted into their quadrants — if they land in the same one, ' +
          'it splits again.',
      )
      .panels(q({ type: 'addNode', id: 'q0', label: labelOf(0), pos: unit('q0') }), ...paint());

    // ---- insertion -----------------------------------------------------------------------
    // Two stages, and the two notes name them: every point goes in, then one box is asked
    // about. 'box query' is the boundary worth scrubbing to. 'insert' is not: it rides the last
    // step of the preamble, at a place the axis's left end already stands for, and it is here to
    // clear the two-label minimum in `phaseTicks` so that 'box query' is drawn at all.
    t.line(1)
      .say(
        'Where the points crowd, the squares get small. ' +
          `A node is labelled with the side of its square, or with the point that ends up in ` +
          `it, and its children are drawn ${QUADRANTS.join(', ')} from left to right.`,
      )
      .phase('insert');
    let edgeCount = 0;

    /** Re-plays the silent build, one point at a time, against the tree drawn so far. */
    const state: { split: boolean; holds: number | null }[] = nodes.map(() => ({
      split: false,
      holds: null,
    }));
    const childrenOf = (index: number): [number, number, number, number] => {
      const kids = nodeAt(nodes, index).children;
      if (kids === null) throw new RangeError('A leaf has no children');
      return kids;
    };
    const quadrantFor = (index: number, p: Point): number => {
      const kids = childrenOf(index);
      return kids.find((child) => containsPoint(nodeAt(nodes, child).region, p)) ?? kids[0];
    };
    const at = (index: number) => state[index] ?? { split: false, holds: null };

    const split = (index: number, why: string): void => {
      const node = nodeAt(nodes, index);
      const entry = at(index);
      entry.split = true;
      const kids = childrenOf(index);
      fresh = crossOf(node.region);
      here = rectCells(node.region, span);
      const side = node.region.x1 - node.region.x0 + 1;
      t.line(6)
        .say(
          `${why} ${rectLabel(node.region)} is ${side} by ${side}, so it splits into four ` +
            `${side / 2} by ${side / 2} quadrants.`,
        )
        .panels(
          ...kids.flatMap((child) => [
            q({
              type: 'addNode',
              id: nodeAt(nodes, child).id,
              label: labelOf(child),
              pos: unit(nodeAt(nodes, child).id),
            }),
            q({
              type: 'addEdge',
              id: `qe${edgeCount++}`,
              from: node.id,
              to: nodeAt(nodes, child).id,
            }),
          ]),
          ...paint(),
        );
      cuts = [...cuts, ...fresh];
      fresh = [];
    };

    const insert = (index: number, point: number): void => {
      const node = nodeAt(nodes, index);
      const entry = at(index);
      if (!entry.split) {
        if (entry.holds === null) {
          entry.holds = point;
          here = rectCells(node.region, span);
          testing = [cellOf(pointOf(points, point), span)];
          t.line(3)
            .say(
              `${name(point)} lands in ${rectLabel(node.region)}, which is empty, so it stops ` +
                'there.',
            )
            .panels(...paint());
          return;
        }
        const held = entry.holds;
        entry.holds = null;
        split(index, `${name(point)} wants the square ${name(held)} is already in.`);
        insert(quadrantFor(index, pointOf(points, held)), held);
        insert(quadrantFor(index, pointOf(points, point)), point);
        return;
      }
      insert(quadrantFor(index, pointOf(points, point)), point);
    };

    points.forEach((_, index) => {
      insert(0, index);
    });

    here = [];
    testing = [];
    const leaves = nodes.filter((node) => node.children === null);
    const held = leaves.filter((node) => node.point !== null).length;
    t.line(11)
      .say(
        `Every point is stored. The square split ${plural(nodes.filter((node) => node.children !== null).length, 'time')}, ` +
          `leaving ${plural(leaves.length, 'square')} of which ${held} hold a point and the rest ` +
          `are empty, and the deepest is ${deepest} splits down. The map above is the ` +
          'tree: small squares where the points crowd together, one big square where they do not.',
      )
      .panels(...paint());

    // ---- a box query ---------------------------------------------------------------------
    windowCells = rectBorderCells(w, span);
    t.line(14)
      .say(
        `Now ask which points lie in the box ${rectLabel(w)}, outlined in teal. Testing every ` +
          `point costs ` +
          `${plural(n, 'test')}. The tree answers by throwing away whole quadrants instead.`,
      )
      .panels(...paint());
    // The note trails the step that outlines the box rather than riding it: `phaseTicks` puts
    // its tick on the note's own step, and a note changes nothing, so a note that led would mark
    // the step before — the finished build, with no box drawn yet.
    t.phase('box query');

    const answer: number[] = [];
    let tested = 0;
    let visited = 0;
    let skippedNodes = 0;
    let skippedPoints = 0;

    const inBox = (index: number): void => {
      const node = nodeAt(nodes, index);
      visited += 1;
      here = rectCells(node.region, span);
      testing = [];
      if (!rectsOverlap(node.region, w)) {
        skippedNodes += 1;
        const inside = pointsUnder(nodes, index);
        skippedPoints += inside.length;
        dropped = [...dropped, ...rectCells(node.region, span)];
        here = [];
        t.line(15)
          .say(
            `${rectLabel(node.region)} is outside the box altogether, so the quadrant goes ` +
              `whole` +
              (inside.length === 0
                ? ', and it was empty anyway.'
                : `: ${plural(inside.length, 'point')} (${inside.map(name).join(', ')}) never tested.`),
          )
          .panels(...paint());
        return;
      }
      if (containsRect(w, node.region)) {
        const inside = pointsUnder(nodes, index);
        skippedPoints += inside.length;
        answer.push(...inside);
        reported = answer.map((i) => cellOf(pointOf(points, i), span));
        here = [];
        t.line(16)
          .say(
            `${rectLabel(node.region)} lies wholly inside the box, so everything under it is an ` +
              `answer without being tested: ${inside.map(name).join(', ') || 'nothing, it is empty'}.`,
          )
          .panels(...paint());
        return;
      }
      if (node.children === null) {
        if (node.point === null) {
          t.line(19)
            .say(`${rectLabel(node.region)} straddles the edge of the box but holds no point.`)
            .panels(...paint());
          return;
        }
        tested += 1;
        const hit = containsPoint(w, pointOf(points, node.point));
        if (hit) answer.push(node.point);
        reported = answer.map((i) => cellOf(pointOf(points, i), span));
        testing = [cellOf(pointOf(points, node.point), span)];
        t.line(18)
          .say(
            `${rectLabel(node.region)} straddles the edge of the box, so its one point has to be ` +
              `tested: ${name(node.point)} is ${hit ? 'inside' : 'outside'}. ` +
              `${plural(tested, 'test')} so far, against ${n} for the plain scan.`,
          )
          .panels(...paint());
        return;
      }
      t.line(21)
        .say(
          `${rectLabel(node.region)} crosses the edge of the box, so its four quadrants are ` +
            'looked at one by one.',
        )
        .panels(...paint());
      for (const child of childrenOf(index)) inBox(child);
    };

    inBox(0);

    here = [];
    testing = [];
    const sorted = [...answer].sort((a, b) => a - b);
    t.line(14)
      .say(
        `${plural(sorted.length, 'point')} in the box: ${sorted.map(name).join(', ') || 'none'}. ` +
          `Only ${plural(tested, 'point')} had to be measured against it, not ${n}: ` +
          `${plural(skippedNodes, 'quadrant')} fell outside the box and went whole, and ` +
          `${plural(skippedPoints, 'point')} were settled without a single comparison. That ` +
          `cost ${plural(visited, 'square')} compared with the box, which on ${n} points is more ` +
          'arithmetic than simply checking all of them. That is the honest shape of it at this ' +
          'size: the structure is for thousands of points, where the squares looked at still ' +
          'grow with the answer and the depth while the scan grows with everything.',
      )
      .panels(...paint());
    t.auxiliary('cost', 'map', {
      tested,
      untested: skippedPoints,
      'in box': sorted.length,
      'all points': n,
    });
    return t.finish();
  },
});
