import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, targetNode, type GraphInput } from './input';
import { distanceTable, finishWithPath, showTree } from './paths';

const source = `function bellmanFord(graph: Graph, s: Node): Map<Node, number> | null {
  const dist = new Map<Node, number>([[s, 0]]);
  for (let round = 1; round < graph.nodes.length; round++) {
    let changed = false;
    for (const [u, v, w] of graph.edges) {
      const du = dist.get(u);
      if (du === undefined) continue;
      if (du + w < (dist.get(v) ?? Infinity)) {
        dist.set(v, du + w);
        changed = true;
      }
    }
    if (!changed) break;
  }
  for (const [u, v, w] of graph.edges) {
    const du = dist.get(u);
    if (du !== undefined && du + w < (dist.get(v) ?? Infinity)) return null;
  }
  return dist;
}
`;

const OPTS = {
  kinds: ['dag', 'connected'] as const,
  directed: true,
  weighted: true,
  weightRange: [-3, 9] as [number, number],
};

export const bellmanFord = defineAlgorithm({
  id: 'bellman-ford',
  name: 'Bellman-Ford',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(V·E)', worst: 'O(V·E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'negative-weights', 'relaxation-rounds', 'negative-cycle-detection'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    directed: true,
    weighted: true,
    weightRange: OPTS.weightRange,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      directed: true,
      weighted: true,
      weightRange: OPTS.weightRange,
    }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true, weighted: true });
    const s = startNode(input.graph);
    const target = targetNode(input.graph);
    if (s === null || target === null) return t.finish();
    const dist = new Map<string, number>([[s, 0]]);
    const parentNode = new Map<string, string>();
    const parentEdge = new Map<string, string>();
    const n = t.ids().length;
    const edges = t.edgeIds();
    t.line(2)
      .say(`Distance to ${t.label(s)} is 0. Relax every edge up to ${n - 1} times.`)
      .setNodeMeta(s, 'd', 0);
    t.pointer('target', target);
    // The rounds are the phases: each one relaxes every edge once, and the last tick is the round
    // that changed nothing, which is what proves the distances final.
    //
    // Only the first seven are labelled. The loop runs up to n - 1 rounds and the schema allows
    // n = 12, so twelve labels is reachable, and past eight the axis drops the lot — the ticks
    // would disappear on exactly the graphs where knowing the round matters most. 'converged'
    // still closes the axis wherever the run stops.
    const ROUNDS_LABELLED = 7;
    for (let round = 1; round < n; round++) {
      let changed = false;
      t.line(3)
        .say(`Round ${round} of at most ${n - 1}.`)
        .auxiliary('round', 'map', { round, changed: false });
      if (round <= ROUNDS_LABELLED) {
        t.line(3)
          .say(
            `Every edge is about to be tried once more. By the end of this round every shortest ` +
              `path of ${String(round)} edge${round === 1 ? '' : 's'} or fewer is settled, ` +
              `whatever order the edges are relaxed in.`,
          )
          .phase(`round ${String(round)}`);
      }
      for (const id of edges) {
        const e = t.state.edges[id];
        if (!e) continue;
        const w = e.weight ?? 0;
        const du = dist.get(e.from);
        t.line(5)
          .say(`Edge ${t.label(e.from)} → ${t.label(e.to)} (weight ${w}).`)
          .highlightEdge([id], 'compare');
        showTree(t, parentEdge);
        if (du === undefined) {
          t.line(7)
            .say(`${t.label(e.from)} has no distance yet. Skip.`)
            .auxiliary('round', 'map', { round, changed });
          continue;
        }
        const cur = dist.get(e.to);
        if (du + w < (cur ?? Infinity)) {
          dist.set(e.to, du + w);
          parentNode.set(e.to, e.from);
          parentEdge.set(e.to, id);
          changed = true;
          t.line(9)
            .say(`${du} + ${w} = ${du + w} beats ${cur ?? '∞'}. Update ${t.label(e.to)}.`)
            .setNodeMeta(e.to, 'd', du + w);
          showTree(t, parentEdge);
          t.line(10).auxiliary('round', 'map', { round, changed: true });
        } else {
          t.line(8)
            .say(`${du} + ${w} = ${du + w} is not better than ${cur}.`)
            .auxiliary('round', 'map', { round, changed });
        }
      }
      t.highlightEdge([], 'compare');
      if (!changed) {
        t.line(13)
          .say(`Nothing changed in round ${round}: distances are final. Stop early.`)
          .note('converged');
        break;
      }
    }
    t.line(15)
      .say('One more pass: if any edge can still relax, a negative cycle is reachable.')
      .auxiliary('distances', 'map', distanceTable(t, dist));
    for (const id of edges) {
      const e = t.state.edges[id];
      if (!e) continue;
      const du = dist.get(e.from);
      const w = e.weight ?? 0;
      if (du !== undefined && du + w < (dist.get(e.to) ?? Infinity)) {
        t.line(17)
          .say(
            `${t.label(e.from)} → ${t.label(e.to)} still relaxes (${du} + ${w} < ${dist.get(e.to)}): a negative cycle is reachable, so distances of every node it can reach are undefined.`,
          )
          .highlightEdge([id], 'error');
        t.highlightNode([e.from, e.to], 'error');
        t.auxiliary('result', 'map', { negativeCycle: true });
        return t.finish();
      }
    }
    t.auxiliary('result', 'map', { negativeCycle: false });
    finishWithPath(t, 19, parentEdge, parentNode, s, target, dist);
    return t.finish();
  },
});
