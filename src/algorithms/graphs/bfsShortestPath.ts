import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { distanceTable, finishWithPath, showTree } from './paths';

const source = `function shortestPath(graph: Graph, s: Node, t: Node): Node[] {
  const parent = new Map<Node, Node | null>([[s, null]]);
  const queue = [s];
  while (queue.length > 0) {
    const u = queue.shift()!;
    if (u === t) break;
    for (const v of graph.neighbors(u)) {
      if (parent.has(v)) continue;
      parent.set(v, u);
      queue.push(v);
    }
  }
  const path: Node[] = [];
  for (let x: Node | null = t; x !== null; x = parent.get(x) ?? null) path.unshift(x);
  return path[0] === s ? path : [];
}
`;

const OPTS = {
  kinds: ['connected', 'grid', 'tree', 'disconnected'] as const,
  presets: ['classic-7'],
};

export const bfsShortestPath = defineAlgorithm({
  id: 'bfs-shortest-path',
  name: 'Shortest path (unweighted, BFS)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'bfs', 'unweighted', 'parent-reconstruction'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, weighted: false });
    const s = startNode(input.graph);
    const target = targetNode(input.graph);
    if (s === null || target === null) return t.finish();
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const dist = new Map<string, number>([[s, 0]]);
    const queue: string[] = [s];
    t.line(2)
      .say(
        `Find the fewest edges from ${t.label(s)} to ${t.label(target)}. Remember each node's parent.`,
      )
      .setNodeMeta(s, 'd', 0);
    t.pointer('target', target);
    t.line(3).auxiliary('queue', 'queue', [t.label(s)]);
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      t.line(5)
        .say(`Dequeue ${t.label(u)}.`)
        .pointer('u', u);
      t.auxiliary(
        'queue',
        'queue',
        queue.map((id) => t.label(id)),
      );
      t.visit(u);
      if (u === target) {
        t.line(6)
          .say(`${t.label(u)} is the target. Stop searching.`)
          .note('reached');
        break;
      }
      for (const { edgeId, to: v } of t.neighbors(u)) {
        t.line(7)
          .say(`Neighbour ${t.label(v)}.`)
          .highlightEdge([...parentEdge.values(), edgeId], 'path');
        showTree(t, parentEdge);
        if (dist.has(v)) {
          t.line(8)
            .say(`${t.label(v)} was already discovered. Skip.`)
            .note('skip');
          continue;
        }
        parentNode.set(v, u);
        parentEdge.set(v, edgeId);
        dist.set(v, (dist.get(u) ?? 0) + 1);
        t.line(9)
          .say(`Discover ${t.label(v)} via ${t.label(u)} at distance ${dist.get(v)}.`)
          .setNodeMeta(v, 'd', dist.get(v) ?? 0);
        showTree(t, parentEdge);
        queue.push(v);
        t.line(10).auxiliary(
          'queue',
          'queue',
          queue.map((id) => t.label(id)),
        );
      }
    }
    t.pointer('u', null);
    t.line(14)
      .say('Walk the parent links back from the target.')
      .auxiliary('distances', 'map', distanceTable(t, dist));
    finishWithPath(t, 15, parentEdge, parentNode, s, target, dist);
    return t.finish();
  },
});
