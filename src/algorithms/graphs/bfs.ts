import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, type GraphInput } from './input';

const source = `function bfs(graph: Graph, start: Node): Map<Node, number> {
  const dist = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length > 0) {
    const u = queue.shift()!;
    for (const v of graph.neighbors(u)) {
      if (dist.has(v)) continue;
      dist.set(v, dist.get(u)! + 1);
      queue.push(v);
    }
  }
  return dist;
}
`;

const OPTS = { kinds: ['connected', 'grid', 'tree', 'bipartite'] as const, presets: ['classic-7'] };

export const bfs = defineAlgorithm({
  id: 'bfs',
  name: 'Breadth-first search',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['traversal', 'queue', 'shortest-path-unweighted', 'levels'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec(input.graph);
    const start = startNode(input.graph);
    if (start === null) return t.finish();
    const dist = new Map<string, number>([[start, 0]]);
    const queue: string[] = [start];
    const q = () => queue.map((id) => t.label(id));
    t.line(2)
      .say(`Start at ${t.label(start)} with distance 0.`)
      .setNodeMeta(start, 'd', 0);
    t.line(3).say('Put the start node in the queue.').auxiliary('queue', 'queue', q());
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      t.line(5)
        .say(`Dequeue ${t.label(u)} (distance ${dist.get(u)}).`)
        .pointer('u', u);
      t.auxiliary('queue', 'queue', q());
      t.visit(u);
      for (const { edgeId, to: v } of t.neighbors(u)) {
        t.line(6)
          .say(`Look at neighbour ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (dist.has(v)) {
          t.line(7)
            .say(`${t.label(v)} already has a distance (${dist.get(v)}). Skip.`)
            .highlightEdge([], 'compare');
          continue;
        }
        const d = (dist.get(u) ?? 0) + 1;
        dist.set(v, d);
        t.line(8)
          .say(`Discover ${t.label(v)} at distance ${d}.`)
          .setNodeMeta(v, 'd', d);
        t.highlightEdge([...treeEdges(t), edgeId], 'path');
        queue.push(v);
        t.line(9)
          .say(`Enqueue ${t.label(v)}.`)
          .auxiliary('queue', 'queue', q());
      }
    }
    t.pointer('u', null);
    const unreachable = t.ids().filter((id) => !dist.has(id));
    if (unreachable.length > 0) t.highlightNode(unreachable, 'muted');
    t.line(12)
      .say(
        `Queue empty. ${dist.size} node${dist.size === 1 ? '' : 's'} reached; distances are shown on each node.`,
      )
      .auxiliary(
        'distances',
        'map',
        Object.fromEntries([...dist].map(([id, d]) => [t.label(id), d])),
      );
    return t.finish();
  },
});

/** Edge ids currently highlighted as tree edges. */
function treeEdges(t: GraphTracer): string[] {
  return t.state.edgeHighlights.find((h) => h.style === 'path')?.ids ?? [];
}
