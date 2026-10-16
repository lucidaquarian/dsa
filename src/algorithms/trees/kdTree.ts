import { plural } from '@/engine/describe';
import { gridFromCells } from '@/engine/reducers/grid';
import { createTreeSnapshot } from '@/engine/reducers/tree';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { buildKdTree, coordinate, nodeAt, splitLine, subtreeIndices } from '../geometry/kd';
import { labelFor, type Point } from '../geometry/points';
import {
  MAX_ARRANGEMENT,
  PLANE,
  arrangementCandidates,
  cellOf,
  clampCount,
  generalPositionPoints,
  planeColLabels,
  planeRowLabels,
  pointOf,
  rectCells,
  rectLabel,
  showDistance,
  squaredDistance,
} from '../geometry/spatial';

const source = `function build(points: Point[], depth = 0): Node | null {
  if (points.length === 0) return null;
  const axis = depth % 2 === 0 ? 'x' : 'y';     // alternate the axis every level
  points.sort((a, b) => a[axis] - b[axis]);
  const mid = points.length >> 1;               // the median point goes on the line
  const here = points[mid];
  const left = build(points.slice(0, mid), depth + 1);
  const right = build(points.slice(mid + 1), depth + 1);
  return { point: here, axis, left, right };
}

function nearest(node: Node | null, q: Point, best: Best): Best {
  if (node === null) return best;
  best = closer(best, node.point);
  const gap = q[node.axis] - node.point[node.axis];
  const near = gap < 0 ? node.left : node.right;
  const far = gap < 0 ? node.right : node.left;
  best = nearest(near, q, best);                // the side q is on, first
  if (gap * gap < best.squared)                 // can the far side hold anything nearer?
    best = nearest(far, q, best);
  return best;
}
`;

const MAP = 'plane';
const TREE = 'tree';
const SIZE = { min: 6, max: 12, default: 10 };

export interface KdTreeInput {
  points: number;
  arrangement: number;
  qx: number;
  qy: number;
}

export const kdTreeSchema: InputSchema = {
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
    { kind: 'int', key: 'qx', label: 'Query x', range: [0, PLANE - 1], default: 2 },
    { kind: 'int', key: 'qy', label: 'Query y', range: [0, PLANE - 1], default: 9 },
  ],
};

export function kdPoints(input: KdTreeInput): Point[] {
  return generalPositionPoints(
    input.arrangement,
    clampCount(input.points, SIZE.min, SIZE.max),
    PLANE,
  );
}

export function queryPoint(input: KdTreeInput): Point {
  return {
    x: clampCount(input.qx, 0, PLANE - 1),
    y: clampCount(input.qy, 0, PLANE - 1),
  };
}

/**
 * True when the root is certain to prune: `q` is further from the root's splitting line than
 * from the nearest point on its own side of it, so by the time the search comes back up to the
 * root the best it holds cannot be beaten by anything across the line.
 *
 * Stated geometrically rather than by running the search, so the generator's guarantee does not
 * depend on the same walk the page traces.
 */
export function prunesAtRoot(points: readonly Point[], q: Point): boolean {
  const nodes = buildKdTree(points, PLANE);
  const root = nodes[0];
  if (root?.axis !== 'x') return false;
  const gap = q.x - root.at;
  if (gap === 0) return false;
  const far = gap < 0 ? root.right : root.left;
  if (far === null) return false;
  const near = gap < 0 ? root.left : root.right;
  const sameSide = subtreeIndices(nodes, near);
  if (sameSide.length === 0) return false;
  const closest = Math.min(...sameSide.map((index) => squaredDistance(q, pointOf(points, index))));
  return gap * gap >= closest;
}

export function generateKdTreeInput(seed: number): KdTreeInput {
  const count = SIZE.min + (Math.abs(seed) % (SIZE.max - SIZE.min + 1));
  for (const arrangement of arrangementCandidates(seed, 200)) {
    const points = generalPositionPoints(arrangement, count, PLANE);
    if (points.length !== count) continue;
    const occupied = new Set(points.map((p) => `${p.x},${p.y}`));
    for (let k = 0; k < PLANE * PLANE; k++) {
      const spot = (k * 37 + arrangement) % (PLANE * PLANE);
      const q = { x: spot % PLANE, y: Math.floor(spot / PLANE) };
      if (occupied.has(`${q.x},${q.y}`)) continue;
      if (prunesAtRoot(points, q)) return { points: count, arrangement, qx: q.x, qy: q.y };
    }
  }
  return { points: count, arrangement: 1, qx: 2, qy: 9 };
}

export const kdTree = defineAlgorithm({
  id: 'kd-tree',
  name: 'K-d tree (2D points)',
  category: 'tree',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['spatial', 'geometry', 'binary-tree', 'nearest-neighbour', 'pruning'],
  source: { ts: source },
  inputSchema: kdTreeSchema,
  generateInput: (seed) => generateKdTreeInput(seed),
  run(input: KdTreeInput) {
    const points = kdPoints(input);
    const q = queryPoint(input);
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
        { name: TREE, kind: 'tree', title: 'the k-d tree', state: createTreeSnapshot() },
      ],
      { weights: [3, 2] },
    );
    const g = (event: EventMap['grid']): PanelEvent => ({ name: MAP, kind: 'grid', event });
    const k = (event: EventMap['tree']): PanelEvent => ({ name: TREE, kind: 'tree', event });

    let skipped: CellRef[] = [];
    let lines: CellRef[] = [];
    let region: CellRef[] = [];
    let cut: CellRef[] = [];
    let winner: CellRef[] = [];
    let measured: CellRef[] = [];
    const paint = (): PanelEvent[] => [
      g({ type: 'highlightCell', cells: skipped, style: 'error' }),
      g({ type: 'highlightCell', cells: lines, style: 'muted' }),
      g({ type: 'highlightCell', cells: region, style: 'active' }),
      g({ type: 'highlightCell', cells: cut, style: 'swap' }),
      g({ type: 'highlightCell', cells: winner, style: 'found' }),
      g({ type: 'highlightCell', cells: measured, style: 'compare' }),
    ];
    const name = (i: number): string => labelFor(i);
    const cellFor = (i: number): CellRef => cellOf(pointOf(points, i), span);
    const qCell = cellOf(q, span);

    if (n === 0) {
      t.line(2).say('There are no points, so there is no tree.').note('empty');
      return t.finish();
    }

    const nodes = buildKdTree(points, span);

    // Two phases: the tree is built once, then one nearest-neighbour query walks it.
    t.line(1)
      .say(
        `${plural(n, 'point')} in the plane, and one question asked of them over and over: ` +
          'which is nearest to somewhere?',
      )
      .panels(...paint());
    t.line(3)
      .say(
        'A k-d tree answers it by cutting the plane in two, then cutting each half in two ' +
          'again, so that most of the points can be dismissed without ever being measured.',
      )
      .phase('build');

    // ---- build ---------------------------------------------------------------------------
    const parentOf = new Map<number, { parent: number; side: 'left' | 'right' }>();
    nodes.forEach((node, slot) => {
      if (node.left !== null) parentOf.set(node.left, { parent: slot, side: 'left' });
      if (node.right !== null) parentOf.set(node.right, { parent: slot, side: 'right' });
    });

    nodes.forEach((node, slot) => {
      const link = parentOf.get(slot);
      const attach: PanelEvent[] =
        link === undefined
          ? [k({ type: 'setRoot', id: node.id })]
          : [
              k({
                type: 'setChild',
                parent: nodeAt(nodes, link.parent).id,
                side: link.side,
                child: node.id,
              }),
            ];
      region = rectCells(node.region, span);
      cut = [];
      if (node.size > 1) {
        t.line(3)
          .say(
            `Level ${node.depth} splits by ${node.axis}. This region — ${rectLabel(node.region)} — ` +
              `holds ${plural(node.size, 'point')}.`,
          )
          .panels(...paint());
      }
      cut = rectCells(splitLine(node), span);
      const half = node.size >> 1;
      t.line(6)
        .say(
          node.size === 1
            ? `${name(node.index)} is alone in ${rectLabel(node.region)}, so it is a leaf.`
            : `The median by ${node.axis} is ${name(node.index)} at ${node.axis} = ${node.at}. ` +
                `The line through it is the split: ${plural(half, 'point')} to one side, ` +
                `${plural(node.size - 1 - half, 'point')} to the other, and none on the line but ` +
                `${name(node.index)} itself.`,
        )
        .panels(
          k({ type: 'createNode', id: node.id, value: name(node.index) }),
          ...attach,
          ...(node.size > 1
            ? [k({ type: 'setNodeMeta', id: node.id, key: node.axis, value: node.at })]
            : []),
          ...paint(),
        );
      if (node.size > 1) lines = [...lines, ...cut];
    });

    region = [];
    cut = [];
    const depth = Math.max(...nodes.map((node) => node.depth)) + 1;
    t.line(9)
      .say(
        `The tree is built: ${plural(nodes.length, 'node')} over ${plural(depth, 'level')}, and ` +
          'every line drawn on the plane is one of them. A node is not a dot on the map — it is ' +
          'a cut across it, and its two children own the two sides.',
      )
      .panels(...paint());

    // ---- nearest neighbour ---------------------------------------------------------------
    // The mark goes on the plane first. The sentence that names the cell has to be on the step
    // that draws it, and the label has to be on a step at or after it: a reader scrubbing to the
    // tick would otherwise read about a `?` and a q that are not there yet.
    t.line(12)
      .say(`Now ask for the point nearest to q, the cell marked (${q.x}, ${q.y}).`)
      .panels(
        // Only into an empty cell: a query typed onto a point must not paint the point away.
        ...(cells[qCell[0]]?.[qCell[1]] === null
          ? [g({ type: 'setCell', row: qCell[0], col: qCell[1], value: '?' })]
          : []),
        g({ type: 'pointer', name: 'q', cell: qCell }),
        ...paint(),
      );
    t.line(12)
      .say(
        `Measuring all ${plural(n, 'point')} would answer it; the tree is here to answer it ` +
          'with fewer.',
      )
      .phase('nearest');

    /** No candidate yet. The index is out of range on purpose, so a stray read is visible. */
    const NOTHING = { index: -1, squared: Number.POSITIVE_INFINITY };
    let best = NOTHING;
    let examined = 0;
    let prunedSubtrees = 0;
    let skippedPoints = 0;

    const search = (slot: number | null): void => {
      if (slot === null) return;
      const node = nodeAt(nodes, slot);
      const squared = squaredDistance(q, pointOf(points, node.index));
      examined += 1;
      const improved = squared < best.squared;
      if (improved) best = { index: node.index, squared };
      region = rectCells(splitLine(node), span);
      measured = [qCell, cellFor(node.index)];
      winner = best.index < 0 ? [] : [qCell, cellFor(best.index)];
      t.line(14)
        .say(
          `${name(node.index)} is ${showDistance(squared)} away. ` +
            (improved
              ? 'That is the nearest so far.'
              : `The nearest so far is still ${name(best.index)} at ` +
                `${showDistance(best.squared)}.`),
        )
        .panels(k({ type: 'visit', id: node.id }), ...paint());

      const gap = coordinate(q, node.axis) - node.at;
      const near = gap < 0 ? node.left : node.right;
      const far = gap < 0 ? node.right : node.left;
      if (near === null && far === null) return;
      const which =
        node.axis === 'x' ? (gap < 0 ? 'left of' : 'right of') : gap < 0 ? 'below' : 'above';
      // A zero gap puts q on the line, where `near` resolves to the greater-coordinate child; and
      // the early return above only fires when BOTH children are null, so `near` alone can be.
      const tie = node.axis === 'x' ? 'right-hand' : 'upper';
      t.line(16)
        .say(
          `q is at ${node.axis} = ${coordinate(q, node.axis)} and the line is at ${node.at}, so ` +
            (gap === 0
              ? `q lies exactly on it. Neither side is nearer, and the walk still has to pick ` +
                `one: a tie goes to the ${tie} side. `
              : `q lies ${which} it. `) +
            (near === null
              ? 'There is nothing on that side to search, so the only question left is whether ' +
                'the other one is worth opening.'
              : 'Search that side first: whatever it holds makes the best possible cutoff for ' +
                'the other one.'),
        )
        .panels(...paint());
      search(near);

      if (far === null) return;
      measured = [];
      region = rectCells(splitLine(node), span);
      winner = best.index < 0 ? [] : [qCell, cellFor(best.index)];
      const reach = Math.abs(gap);
      const beaten = gap * gap < best.squared;
      const behind = subtreeIndices(nodes, far);
      if (beaten) {
        t.line(19)
          .say(
            `Across the line, the nearest anything could possibly be is ${reach.toFixed(2)} — ` +
              `the distance from q to the line itself. The best so far is ` +
              `${showDistance(best.squared)}, which is further, so the other side has to ` +
              'be searched too.',
          )
          .panels(...paint());
        search(far);
      } else {
        prunedSubtrees += 1;
        skippedPoints += behind.length;
        skipped = [...skipped, ...rectCells(nodeAt(nodes, far).region, span)];
        t.line(19)
          .say(
            `Across the line, nothing can be nearer than ${reach.toFixed(2)}, and the best so ` +
              `far is ${showDistance(best.squared)}. So the whole subtree over there is ` +
              `dropped unmeasured: ${plural(behind.length, 'point')} ` +
              `(${behind.map(name).join(', ')}) never looked at.`,
          )
          .panels(k({ type: 'highlightNode', ids: [], style: 'active' }), ...paint());
      }
    };

    search(0);

    region = [];
    measured = [];
    winner = best.index < 0 ? [] : [qCell, cellFor(best.index)];
    t.line(21)
      .say(
        `The nearest point to (${q.x}, ${q.y}) is ${name(best.index)}, ` +
          `${showDistance(best.squared)} away. It took ${plural(examined, 'measurement')}; ` +
          `a scan of the list takes ${n}. ` +
          (prunedSubtrees > 0
            ? `${plural(prunedSubtrees, 'subtree')} were dropped whole, and the ` +
              `${plural(skippedPoints, 'point')} inside them were never touched — that is what ` +
              'the tree bought.'
            : 'Nothing was pruned this time: every subtree was near enough to the query to be ' +
              'worth opening, which is what happens when the query sits in the middle of the ' +
              'cloud.'),
      )
      .panels(...paint());
    t.auxiliary('cost', 'map', {
      measured: examined,
      skipped: skippedPoints,
      'all points': n,
      nearest: name(best.index),
    });
    return t.finish();
  },
});
