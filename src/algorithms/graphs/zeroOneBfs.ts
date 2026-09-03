import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { distanceTable, finishWithPath, showTree } from './paths';

const source = `function zeroOneBfs(graph: Graph, s: Node): Map<Node, number> {
  const dist = new Map<Node, number>([[s, 0]]);
  const deque = [s];
  while (deque.length > 0) {
    const u = deque.shift()!;
    for (const { to: v, weight } of graph.edges(u)) {
      const nd = dist.get(u)! + weight;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        if (weight === 0) deque.unshift(v);
        else deque.push(v);
      }
    }
  }
  return dist;
}
`;

const OPTS = {
  kinds: ['connected', 'grid'] as const,
  weighted: true,
  weightRange: [0, 1] as [number, number],
};

export const zeroOneBfs = defineAlgorithm({
  id: 'zero-one-bfs',
  name: '0-1 BFS',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'deque', 'weights-0-1'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    weighted: true,
    weightRange: OPTS.weightRange,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      weighted: true,
      weightRange: OPTS.weightRange,
    }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, weighted: true });
    const s = startNode(input.graph);
    const target = targetNode(input.graph);
    if (s === null || target === null) return t.finish();
    const dist = new Map<string, number>([[s, 0]]);
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const deque: string[] = [s];
    const show = () => {
      t.auxiliary(
        'deque',
        'array',
        deque.map((id) => `${t.label(id)}:${dist.get(id)}`),
      );
    };
    t.line(2)
      .say(
        'Edges weigh 0 or 1, so a deque replaces the priority queue: 0-edges go to the front, 1-edges to the back.',
      )
      .setNodeMeta(s, 'd', 0);
    t.pointer('target', target);
    t.line(3).note('start');
    show();
    while (deque.length > 0) {
      const u = deque.shift();
      if (u === undefined) break;
      t.line(5)
        .say(`Take ${t.label(u)} from the front (distance ${dist.get(u)}).`)
        .pointer('u', u);
      show();
      t.visit(u);
      for (const { edgeId, to: v, weight } of t.neighbors(u)) {
        const w = weight ?? 1;
        const nd = (dist.get(u) ?? 0) + w;
        t.line(7)
          .say(`Edge to ${t.label(v)} weighs ${w}: candidate ${nd}.`)
          .highlightEdge([edgeId], 'compare');
        showTree(t, parentEdge);
        const cur = dist.get(v);
        if (nd < (cur ?? Infinity)) {
          dist.set(v, nd);
          parentNode.set(v, u);
          parentEdge.set(v, edgeId);
          t.line(9)
            .say(`Update ${t.label(v)} to ${nd}.`)
            .setNodeMeta(v, 'd', nd);
          showTree(t, parentEdge);
          if (w === 0) {
            deque.unshift(v);
            t.line(10)
              .say(`Weight 0: push ${t.label(v)} to the front.`)
              .note('front');
          } else {
            deque.push(v);
            t.line(11)
              .say(`Weight 1: push ${t.label(v)} to the back.`)
              .note('back');
          }
          show();
        }
      }
      t.highlightEdge([], 'compare');
    }
    t.pointer('u', null);
    t.line(15).say('Deque empty.').auxiliary('distances', 'map', distanceTable(t, dist));
    finishWithPath(t, 15, parentEdge, parentNode, s, target, dist);
    return t.finish();
  },
});
