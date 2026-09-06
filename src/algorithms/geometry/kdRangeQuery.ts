import { plural } from '@/engine/describe';
import { gridFromCells } from '@/engine/reducers/grid';
import { createTreeSnapshot } from '@/engine/reducers/tree';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { buildKdTree, nodeAt, splitLine, subtreeIndices, type KdNode } from './kd';
import { labelFor, type Point } from './points';
import {
  MAX_ARRANGEMENT,
  PLANE,
  arrangementCandidates,
  cellOf,
  clampCount,
  containsPoint,
  containsRect,
  generalPositionPoints,
  planeColLabels,
  planeRowLabels,
  pointOf,
  rectBorderCells,
  rectCells,
  rectLabel,
  rectsOverlap,
  type Rect,
} from './spatial';

const source = `function report(node: Node | null, w: Rect, out: Point[]): void {
  if (node === null) return;
  if (!overlaps(node.region, w)) return;        // wholly outside: drop the subtree unread
  if (covers(w, node.region)) {                 // wholly inside: take it without testing
    out.push(...everyPointUnder(node));
    return;
  }
  if (inside(w, node.point)) out.push(node.point);
  report(node.left, w, out);
  report(node.right, w, out);
}

function query(root: Node, w: Rect): Point[] {
  const out: Point[] = [];
  report(root, w, out);
  return out;
}
`;

const MAP = 'plane';
const TREE = 'tree';
const SIZE = { min: 10, max: 12, default: 12 };

export interface RangeQueryInput {
  points: number;
  arrangement: number;
  left: number;
  bottom: number;
  width: number;
  height: number;
}

export const rangeQuerySchema: InputSchema = {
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
    { kind: 'int', key: 'left', label: 'Window x', range: [0, PLANE - 1], default: 0 },
    { kind: 'int', key: 'bottom', label: 'Window y', range: [0, PLANE - 1], default: 0 },
    { kind: 'int', key: 'width', label: 'Window width', range: [1, PLANE], default: 5 },
    { kind: 'int', key: 'height', label: 'Window height', range: [1, PLANE], default: 5 },
  ],
};

export function rangeQueryPoints(input: RangeQueryInput): Point[] {
  return generalPositionPoints(
    input.arrangement,
    clampCount(input.points, SIZE.min, SIZE.max),
    PLANE,
  );
}

export function queryWindow(input: RangeQueryInput): Rect {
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
 * What makes a window worth drawing: it has to hold something, it has to leave a whole subtree
 * outside itself, and it has to swallow a whole subtree — the two cases the walk exists to
 * exploit. Each is read off the tree and the window directly rather than by running the search,
 * so the generator's promise does not lean on the walk the page traces.
 */
function windowIsInteresting(nodes: readonly KdNode[], points: readonly Point[], w: Rect): boolean {
  const inside = points.filter((p) => containsPoint(w, p)).length;
  if (inside < 3 || inside > points.length - 3) return false;
  const dropped = nodes.filter((node) => !rectsOverlap(node.region, w)).length;
  const swallowed = nodes.some((node) => node.depth > 0 && containsRect(w, node.region));
  return dropped >= 2 && swallowed;
}

export function generateRangeQueryInput(seed: number): RangeQueryInput {
  const count = SIZE.min + (Math.abs(seed) % (SIZE.max - SIZE.min + 1));
  for (const arrangement of arrangementCandidates(seed, 120)) {
    const points = generalPositionPoints(arrangement, count, PLANE);
    if (points.length !== count) continue;
    const nodes = buildKdTree(points, PLANE);
    for (let k = 0; k < 2000; k++) {
      const spot = (k * 613 + arrangement * 7) % 2000;
      const left = spot % PLANE;
      const bottom = Math.floor(spot / PLANE) % PLANE;
      const width = 3 + (Math.floor(spot / (PLANE * PLANE)) % 6);
      const height = 3 + ((Math.floor(spot / (PLANE * PLANE)) + spot) % 6);
      const candidate = { points: count, arrangement, left, bottom, width, height };
      if (windowIsInteresting(nodes, points, queryWindow(candidate))) return candidate;
    }
  }
  return { points: count, arrangement: 1, left: 0, bottom: 0, width: 5, height: 5 };
}

export const kdRangeQuery = defineAlgorithm({
  id: 'kd-range-query',
  name: 'K-d tree range query',
  category: 'geometry',
  structure: 'composite',
  complexity: {
    time: { best: 'O(log n + k)', average: 'O(√n + k)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['spatial', 'geometry', 'range-search', 'pruning', 'binary-tree'],
  source: { ts: source },
  inputSchema: rangeQuerySchema,
  generateInput: (seed) => generateRangeQueryInput(seed),
  run(input: RangeQueryInput) {
    const points = rangeQueryPoints(input);
    const w = queryWindow(input);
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
    const name = (i: number): string => labelFor(i);
    const cellFor = (i: number): CellRef => cellOf(pointOf(points, i), span);

    let windowCells: CellRef[] = [];
    let dropped: CellRef[] = [];
    let swallowed: CellRef[] = [];
    let lines: CellRef[] = [];
    let here: CellRef[] = [];
    let reported: CellRef[] = [];
    let testing: CellRef[] = [];
    const paint = (): PanelEvent[] => [
      g({ type: 'highlightCell', cells: dropped, style: 'error' }),
      g({ type: 'highlightCell', cells: swallowed, style: 'visited' }),
      g({ type: 'highlightCell', cells: lines, style: 'muted' }),
      g({ type: 'highlightCell', cells: here, style: 'active' }),
      g({ type: 'highlightCell', cells: windowCells, style: 'path' }),
      g({ type: 'highlightCell', cells: reported, style: 'found' }),
      g({ type: 'highlightCell', cells: testing, style: 'compare' }),
    ];

    if (n === 0) {
      t.line(2).say('There are no points to search.').note('empty');
      return t.finish();
    }

    const nodes = buildKdTree(points, span);
    const parentOf = new Map<number, { parent: number; side: 'left' | 'right' }>();
    nodes.forEach((node, slot) => {
      if (node.left !== null) parentOf.set(node.left, { parent: slot, side: 'left' });
      if (node.right !== null) parentOf.set(node.right, { parent: slot, side: 'right' });
    });
    const build: PanelEvent[] = nodes.flatMap((node, slot) => {
      const link = parentOf.get(slot);
      return [
        k({ type: 'createNode', id: node.id, value: name(node.index) }),
        link === undefined
          ? k({ type: 'setRoot', id: node.id })
          : k({
              type: 'setChild',
              parent: nodeAt(nodes, link.parent).id,
              side: link.side,
              child: node.id,
            }),
        ...(node.size > 1
          ? [k({ type: 'setNodeMeta', id: node.id, key: node.axis, value: node.at })]
          : []),
      ];
    });
    lines = nodes
      .filter((node) => node.size > 1)
      .flatMap((node) => rectCells(splitLine(node), span));

    t.line(13)
      .say(
        `The k-d tree over these ${plural(n, 'point')} is already built: every grey line is one ` +
          'of its nodes, and every node owns the rectangle its line cuts in two. The question ' +
          'now is which points lie in a given box.',
      )
      .panels(...build, ...paint());

    windowCells = rectBorderCells(w, span);
    t.line(15)
      .say(
        `The window is ${rectLabel(w)}, outlined in teal. Testing every point against it costs ` +
          `${plural(n, 'test')} and always will. The tree is here to answer with fewer.`,
      )
      .panels(...paint());

    let tested = 0;
    let untested = 0;
    let prunedSubtrees = 0;
    let wholeSubtrees = 0;
    const answer: number[] = [];
    const prunedIds: string[] = [];
    const wholeIds: string[] = [];

    const report = (slot: number | null): void => {
      if (slot === null) return;
      const node = nodeAt(nodes, slot);
      here = rectCells(node.size > 1 ? splitLine(node) : node.region, span);
      testing = [];
      if (!rectsOverlap(node.region, w)) {
        prunedSubtrees += 1;
        untested += node.size;
        prunedIds.push(node.id);
        dropped = [...dropped, ...rectCells(node.region, span)];
        here = [];
        t.line(3)
          .say(
            `${rectLabel(node.region)} does not meet the window at all, so the whole subtree ` +
              `goes: ${plural(node.size, 'point')} ` +
              `(${subtreeIndices(nodes, slot).map(name).join(', ')}) never tested.`,
          )
          .panels(k({ type: 'highlightNode', ids: [...prunedIds], style: 'error' }), ...paint());
        return;
      }
      if (containsRect(w, node.region)) {
        wholeSubtrees += 1;
        untested += node.size;
        wholeIds.push(node.id);
        const all = subtreeIndices(nodes, slot);
        answer.push(...all);
        swallowed = [...swallowed, ...rectCells(node.region, span)];
        reported = answer.map(cellFor);
        here = [];
        t.line(5)
          .say(
            `${rectLabel(node.region)} lies entirely inside the window, so every point under ` +
              `this node is an answer without being tested: ${all.map(name).join(', ')}.`,
          )
          .panels(k({ type: 'highlightNode', ids: [...wholeIds], style: 'path' }), ...paint());
        return;
      }
      tested += 1;
      const hit = containsPoint(w, pointOf(points, node.index));
      if (hit) answer.push(node.index);
      reported = answer.map(cellFor);
      testing = [cellFor(node.index)];
      t.line(8)
        .say(
          `${rectLabel(node.region)} straddles the window's edge, so this node has to be opened. ` +
            `Test its own point: ${name(node.index)} is ${hit ? 'inside' : 'outside'} the ` +
            `window. ${plural(tested, 'test')} so far, against ${n} for the plain scan.`,
        )
        .panels(k({ type: 'visit', id: node.id }), ...paint());
      report(node.left);
      report(node.right);
    };

    report(0);

    here = [];
    testing = [];
    reported = answer.map(cellFor);
    const sorted = [...answer].sort((a, b) => a - b);
    t.line(16)
      .say(
        `${plural(sorted.length, 'point')} in the window: ${sorted.map(name).join(', ') || 'none'}. ` +
          `It took ${plural(tested, 'test')} instead of ${n}, because ` +
          `${plural(prunedSubtrees, 'subtree')} lay wholly outside the window and ` +
          `${plural(wholeSubtrees, 'subtree')} lay wholly inside it. ` +
          `${plural(untested, 'point')} were settled without ever being compared with the box.`,
      )
      .panels(...paint());
    t.auxiliary('cost', 'map', {
      tested,
      untested,
      'in window': sorted.length,
      'all points': n,
    });
    return t.finish();
  },
});
