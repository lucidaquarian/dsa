import { defineAlgorithm } from '@/engine/registry';
import { createGraphSnapshot, neighbors, nodeIds } from '@/engine/reducers/graph';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, targetNode, type GraphInput } from './input';
import { distanceTable, finishWithPath, showTree } from './paths';

const source = `function dagShortestPath(graph: Graph, s: Node): Map<Node, number> {
  const order = topologicalSort(graph);
  const dist = new Map<Node, number>([[s, 0]]);
  for (const u of order) {
    const du = dist.get(u);
    if (du === undefined) continue;
    for (const { to: v, weight } of graph.edges(u)) {
      if (du + weight < (dist.get(v) ?? Infinity)) dist.set(v, du + weight);
    }
  }
  return dist;
}
`;

const OPTS = {
  kinds: ['dag'] as const,
  presets: ['dag-6'],
  directed: true,
  weighted: true,
  weightRange: [-2, 9] as [number, number],
};

/** Kahn's order, computed silently. */
export function topoOrder(spec: GraphInput['graph']): string[] {
  const s = createGraphSnapshot({ ...spec, directed: true });
  const indeg = new Map<string, number>(nodeIds(s).map((id) => [id, 0]));
  for (const e of Object.values(s.edges)) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const queue = nodeIds(s).filter((id) => indeg.get(id) === 0);
  const order: string[] = [];
  while (queue.length) {
    const u = queue.shift();
    if (!u) break;
    order.push(u);
    for (const nb of neighbors(s, u)) {
      const d = (indeg.get(nb.to) ?? 0) - 1;
      indeg.set(nb.to, d);
      if (d === 0) queue.push(nb.to);
    }
  }
  return order;
}

export const dagShortestPath = defineAlgorithm({
  id: 'dag-shortest-path',
  name: 'Shortest path in a DAG',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'dag', 'topological-order', 'negative-weights-ok'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    presets: OPTS.presets,
    directed: true,
    weighted: true,
    weightRange: OPTS.weightRange,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      presets: OPTS.presets,
      directed: true,
      weighted: true,
      weightRange: OPTS.weightRange,
    }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true, weighted: true });
    const order = topoOrder(input.graph);
    const s = order[0];
    const target = targetNode(input.graph);
    if (s === undefined || target === null) return t.finish();
    const dist = new Map<string, number>([[s, 0]]);
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    t.line(2)
      .say(
        `Topological order: ${order.map((id) => t.label(id)).join(' → ')}. Each node is processed after everything that can reach it.`,
      )
      .auxiliary(
        'order',
        'array',
        order.map((id) => t.label(id)),
      );
    t.line(3)
      .say(`Start at ${t.label(s)}, the first node in that order, with distance 0.`)
      .setNodeMeta(s, 'd', 0);
    t.pointer('target', target);
    for (const u of order) {
      const du = dist.get(u);
      t.line(4)
        .say(`Next in order: ${t.label(u)}.`)
        .pointer('u', u);
      if (du === undefined) {
        t.line(6)
          .say(`${t.label(u)} is unreachable from ${t.label(s)}. Skip.`)
          .note('skip');
        continue;
      }
      t.visit(u);
      for (const { edgeId, to: v, weight } of t.neighbors(u)) {
        const w = weight ?? 0;
        t.line(7)
          .say(`Edge to ${t.label(v)} (weight ${w}): candidate ${du + w}.`)
          .highlightEdge([edgeId], 'compare');
        showTree(t, parentEdge);
        const cur = dist.get(v);
        if (du + w < (cur ?? Infinity)) {
          dist.set(v, du + w);
          parentNode.set(v, u);
          parentEdge.set(v, edgeId);
          t.line(8)
            .say(`Update ${t.label(v)} to ${du + w}.`)
            .setNodeMeta(v, 'd', du + w);
          showTree(t, parentEdge);
        }
      }
      t.highlightEdge([], 'compare');
    }
    t.pointer('u', null);
    t.line(11)
      .say('Every reachable node was relaxed exactly once, in order.')
      .auxiliary('distances', 'map', distanceTable(t, dist));
    finishWithPath(t, 11, parentEdge, parentNode, s, target, dist);
    return t.finish();
  },
});
