import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function isBipartite(graph: Graph): boolean {
  const side = new Map<Node, 0 | 1>();
  for (const s of graph.nodes) {
    if (side.has(s)) continue;
    side.set(s, 0);
    const queue = [s];
    while (queue.length > 0) {
      const u = queue.shift()!;
      for (const v of graph.neighbors(u)) {
        if (!side.has(v)) {
          side.set(v, side.get(u) === 0 ? 1 : 0);
          queue.push(v);
        } else if (side.get(v) === side.get(u)) {
          return false;
        }
      }
    }
  }
  return true;
}
`;

const OPTS = { kinds: ['bipartite', 'connected', 'cycle', 'grid'] as const };

export const bipartiteCheck = defineAlgorithm({
  id: 'bipartite-check',
  name: 'Bipartite check (2-colouring)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['bfs', 'colouring', 'undirected'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds] }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds] }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const side = new Map<string, 0 | 1>();
    const paint = () => {
      t.highlightNode(
        [...side].filter(([, s]) => s === 0).map(([id]) => id),
        'path',
      );
      t.highlightNode(
        [...side].filter(([, s]) => s === 1).map(([id]) => id),
        'visited',
      );
    };
    t.line(2)
      .say('Colour nodes with two sides so that every edge joins different sides.')
      .note('start');
    for (const s of t.ids()) {
      if (side.has(s)) continue;
      side.set(s, 0);
      t.line(5)
        .say(`${t.label(s)} is uncoloured: give it side 0.`)
        .setNodeMeta(s, 'side', 0);
      paint();
      const queue: string[] = [s];
      t.line(6).auxiliary('queue', 'queue', [t.label(s)]);
      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) break;
        t.line(8)
          .say(`Dequeue ${t.label(u)} (side ${side.get(u)}).`)
          .pointer('u', u);
        t.auxiliary(
          'queue',
          'queue',
          queue.map((id) => t.label(id)),
        );
        for (const { edgeId, to: v } of t.neighbors(u)) {
          t.line(9)
            .say(`Edge ${t.label(u)} – ${t.label(v)}.`)
            .highlightEdge([edgeId], 'compare');
          if (!side.has(v)) {
            const sv = side.get(u) === 0 ? 1 : 0;
            side.set(v, sv);
            t.line(11)
              .say(`${t.label(v)} gets the opposite side, ${sv}.`)
              .setNodeMeta(v, 'side', sv);
            paint();
            queue.push(v);
            t.line(12).auxiliary(
              'queue',
              'queue',
              queue.map((id) => t.label(id)),
            );
          } else if (side.get(v) === side.get(u)) {
            t.line(14)
              .say(`${t.label(u)} and ${t.label(v)} share side ${side.get(u)}: not bipartite.`)
              .highlightEdge([edgeId], 'error');
            t.highlightNode([u, v], 'error');
            t.highlightEdge([], 'compare');
            t.pointer('u', null);
            t.auxiliary('result', 'map', { bipartite: false });
            return t.finish();
          }
        }
        t.highlightEdge([], 'compare');
      }
    }
    t.pointer('u', null);
    t.line(19)
      .say('Every edge joins different sides: the graph is bipartite.')
      .auxiliary('result', 'map', { bipartite: true });
    return t.finish();
  },
});
