import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { finishWithPath, showTree } from './paths';

const source = `function aStar(graph: Graph, s: Node, t: Node): Node[] {
  const g = new Map<Node, number>([[s, 0]]);
  const parent = new Map<Node, Node>();
  const open = new MinHeap<[number, Node]>([[h(s, t), s]]);
  const closed = new Set<Node>();
  while (open.size > 0) {
    const [, u] = open.pop();
    if (u === t) return reconstruct(parent, t);
    if (closed.has(u)) continue;
    closed.add(u);
    for (const v of graph.neighbours(u)) {
      const ng = g.get(u)! + 1;              // one step on the grid, so every move costs 1
      if (ng < (g.get(v) ?? Infinity)) {
        g.set(v, ng);
        parent.set(v, u);
        open.push([ng + h(v, t), v]);
      }
    }
  }
  return [];
}
`;

const OPTS = { kinds: ['grid'] as const, size: { min: 6, max: 30, default: 20 } };

/** Row and column from a grid node id such as `r3c5`, or null when the id is not a cell. */
function cellOf(id: string): [number, number] | null {
  const m = /^r(\d+)c(\d+)$/.exec(id);
  return m === null ? null : [Number(m[1]), Number(m[2])];
}

/**
 * Manhattan distance between two grid cells, and zero when either end is not one.
 *
 * A* is only guaranteed to find the shortest route while h never overestimates what is left,
 * and every edge on this page costs 1. An id that is not of the form r<row>c<col> has no
 * position to measure, and reading it as cell (0, 0) put such a node at the top-left corner of
 * the maze: for a target added in the graph editor — which names its nodes n0, n1, … — h(r4c4)
 * came out 8 against a true remaining cost of 1. A* then popped the target with a worse g than
 * necessary while the cheaper route was still queued behind an inflated f, and the page
 * announced a ten-hop route as optimal when a nine-hop one existed.
 *
 * Zero is the honest guess for a node with no position: it cannot overestimate, and A* with
 * h = 0 is a uniform-cost search — still correct, only less pointed.
 */
export function manhattan(a: string, b: string): number {
  const from = cellOf(a);
  const to = cellOf(b);
  if (from === null || to === null) return 0;
  return Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]);
}

export const aStar = defineAlgorithm({
  id: 'a-star',
  name: 'A* on a grid maze',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(E log V)', worst: 'O(E log V)' }, space: 'O(V)' },
  tags: ['shortest-path', 'heuristic', 'manhattan', 'priority-queue', 'grid'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, weighted: false });
    const s = startNode(input.graph);
    const target = targetNode(input.graph);
    if (s === null || target === null) return t.finish();
    const h = (id: string) => manhattan(id, target);
    const g = new Map<string, number>([[s, 0]]);
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const open: [number, string][] = [[h(s), s]];
    const closed = new Set<string>();
    const showOpen = () => {
      t.auxiliary(
        'open',
        'array',
        [...open].sort((a, b) => a[0] - b[0]).map(([f, id]) => `${t.label(id)}:f${f}`),
      );
    };
    t.line(2)
      .say(
        `Start ${t.label(s)}, target ${t.label(target)}. g is the cost so far; h is the Manhattan distance to the target, a lower bound.`,
      )
      .setNodeMeta(s, 'g', 0);
    t.pointer('target', target);
    t.line(4)
      .say(`Open set starts with the start node at f = g + h = ${h(s)}.`)
      .setNodeMeta(s, 'h', h(s));
    showOpen();
    while (open.length > 0) {
      open.sort((a, b) => a[0] - b[0]);
      const head = open.shift();
      if (!head) break;
      const [f, u] = head;
      t.line(7)
        .say(`Pop ${t.label(u)} with the lowest f = ${f}.`)
        .pointer('u', u);
      showOpen();
      if (u === target) {
        t.line(8)
          .say('That is the target: the path found is optimal because h never overestimates.')
          .note('goal');
        t.pointer('u', null);
        finishWithPath(t, 8, parentEdge, parentNode, s, target, g);
        return t.finish();
      }
      if (closed.has(u)) {
        t.line(9)
          .say(`${t.label(u)} is already closed. Skip.`)
          .note('closed');
        continue;
      }
      closed.add(u);
      t.line(10)
        .say(`Close ${t.label(u)}.`)
        .visit(u);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        const ng = (g.get(u) ?? 0) + 1;
        t.line(12)
          .say(`Neighbour ${t.label(v)}: g would be ${ng}.`)
          .highlightEdge([edgeId], 'compare');
        showTree(t, parentEdge);
        const cur = g.get(v);
        if (ng < (cur ?? Infinity)) {
          g.set(v, ng);
          parentNode.set(v, u);
          parentEdge.set(v, edgeId);
          t.line(14)
            .say(
              `Better than ${cur ?? '∞'}. g(${t.label(v)}) = ${ng}, h = ${h(v)}, f = ${ng + h(v)}.`,
            )
            .setNodeMeta(v, 'g', ng);
          t.setNodeMeta(v, 'h', h(v));
          showTree(t, parentEdge);
          open.push([ng + h(v), v]);
          t.line(16).note('push');
          showOpen();
        }
      }
      t.highlightEdge([], 'compare');
    }
    t.pointer('u', null);
    t.line(20)
      .say(`Open set empty: ${t.label(target)} cannot be reached through the walls.`)
      .highlightNode([target], 'error');
    t.auxiliary('path', 'array', []);
    return t.finish();
  },
});
