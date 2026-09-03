import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { distanceTable, finishWithPath, showTree } from './paths';

const source = `function dijkstra(graph: Graph, s: Node): Map<Node, number> {
  const dist = new Map<Node, number>([[s, 0]]);
  const pq = new MinHeap<[number, Node]>([[0, s]]);
  const done = new Set<Node>();
  while (pq.size > 0) {
    const [d, u] = pq.pop();
    if (done.has(u)) continue;
    done.add(u);
    for (const { to: v, weight } of graph.edges(u)) {
      const nd = d + weight;
      if (nd < (dist.get(v) ?? Infinity)) {
        dist.set(v, nd);
        pq.push([nd, v]);
      }
    }
  }
  return dist;
}
`;

const OPTS = {
  kinds: ['connected', 'grid', 'dag'] as const,
  presets: ['classic-7'],
  weighted: true,
};

export const dijkstra = defineAlgorithm({
  id: 'dijkstra',
  name: "Dijkstra's shortest paths",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O((V + E) log V)', average: 'O((V + E) log V)', worst: 'O((V + E) log V)' },
    space: 'O(V)',
  },
  tags: ['shortest-path', 'priority-queue', 'greedy', 'non-negative-weights'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, weighted: true });
    const s = startNode(input.graph);
    const target = targetNode(input.graph);
    if (s === null || target === null) return t.finish();
    const dist = new Map<string, number>([[s, 0]]);
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const pq: [number, string][] = [[0, s]];
    const done = new Set<string>();
    const showPq = () => {
      t.auxiliary(
        'pq',
        'array',
        [...pq].sort((a, b) => a[0] - b[0]).map(([d, id]) => `${t.label(id)}:${d}`),
      );
    };
    t.line(2)
      .say(`Distance to ${t.label(s)} is 0; everything else is unknown (∞).`)
      .setNodeMeta(s, 'd', 0);
    t.pointer('target', target);
    t.line(3).say('The priority queue holds (distance, node) pairs, smallest first.').note('pq');
    showPq();
    while (pq.length > 0) {
      pq.sort((a, b) => a[0] - b[0]);
      const head = pq.shift();
      if (!head) break;
      const [d, u] = head;
      t.line(6)
        .say(`Pop the closest entry: ${t.label(u)} at distance ${d}.`)
        .pointer('u', u);
      showPq();
      if (done.has(u)) {
        t.line(7)
          .say(`${t.label(u)} is already settled (a stale entry). Skip.`)
          .note('stale');
        continue;
      }
      done.add(u);
      t.line(8)
        .say(`Settle ${t.label(u)}: ${d} is final.`)
        .visit(u);
      for (const { edgeId, to: v, weight } of t.neighbors(u)) {
        const w = weight ?? 1;
        const nd = d + w;
        t.line(10)
          .say(`Edge to ${t.label(v)} with weight ${w}: candidate distance ${nd}.`)
          .highlightEdge([edgeId], 'compare');
        showTree(t, parentEdge);
        const cur = dist.get(v);
        if (nd < (cur ?? Infinity)) {
          dist.set(v, nd);
          parentNode.set(v, u);
          parentEdge.set(v, edgeId);
          t.line(12)
            .say(`${nd} beats ${cur ?? '∞'}. Update ${t.label(v)}.`)
            .setNodeMeta(v, 'd', nd);
          showTree(t, parentEdge);
          pq.push([nd, v]);
          t.line(13)
            .say(`Push (${nd}, ${t.label(v)}).`)
            .note('push');
          showPq();
        } else {
          t.line(11).say(`${nd} is not better than ${cur}. Keep it.`).note('keep');
        }
      }
      t.highlightEdge([], 'compare');
    }
    t.pointer('u', null);
    t.line(17)
      .say('Queue empty: every reachable node is settled.')
      .auxiliary('distances', 'map', distanceTable(t, dist));
    finishWithPath(t, 17, parentEdge, parentNode, s, target, dist);
    return t.finish();
  },
});
