import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, startNode, type GraphInput } from './input';
import { showTree } from './paths';

const source = `function spfa(graph: Graph, s: Node): Map<Node, number> | null {
  const dist = new Map([[s, 0]]);
  const queue = [s];                          // nodes whose distance just improved
  const inQueue = new Set([s]);               // no node waits twice
  const pops = new Map<Node, number>();
  while (queue.length > 0) {
    const u = queue.shift();
    inQueue.delete(u);
    pops.set(u, (pops.get(u) ?? 0) + 1);
    if (pops.get(u) >= graph.nodes.length) return null;   // negative cycle
    for (const [v, w] of graph.out(u)) {
      if (dist.get(u) + w < (dist.get(v) ?? Infinity)) {
        dist.set(v, dist.get(u) + w);
        if (!inQueue.has(v)) { queue.push(v); inQueue.add(v); }
      }
    }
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

export const spfa = defineAlgorithm({
  id: 'spfa',
  name: 'SPFA (queue-based Bellman-Ford)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(E)', worst: 'O(V·E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'negative-weights', 'queue', 'relaxation'],
  source: { ts: source },
  inputSchema: graphSchema({ ...OPTS, kinds: [...OPTS.kinds] }),
  /**
   * `startNode` is whichever node comes first in the spec, and on a directed graph that node
   * often reaches almost nothing — one seed relaxed a single edge, which demonstrates nothing
   * about a queue that exists to avoid wasted relaxations. The graph is left exactly as
   * generated; only the node order changes, so the search starts from the node that reaches the
   * most others.
   */
  generateInput: (seed) => {
    const input = generateGraphInput(seed, { ...OPTS, kinds: [...OPTS.kinds] });
    const nodes = input.graph.nodes;
    const out = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
    for (const e of input.graph.edges) out.get(e.from)?.push(e.to);
    const reachCount = (from: string): number => {
      const seen = new Set([from]);
      const stack = [from];
      while (stack.length > 0) {
        const cur = stack.pop();
        if (cur === undefined) continue;
        for (const next of out.get(cur) ?? []) {
          if (!seen.has(next)) {
            seen.add(next);
            stack.push(next);
          }
        }
      }
      return seen.size;
    };
    let best = nodes[0];
    if (!best) return input;
    let bestReach = reachCount(best.id);
    for (const node of nodes) {
      const reach = reachCount(node.id);
      if (reach > bestReach) {
        best = node;
        bestReach = reach;
      }
    }
    const chosen = best;
    const reordered = [chosen, ...nodes.filter((n) => n.id !== chosen.id)];
    return { ...input, graph: { ...input.graph, nodes: reordered } };
  },
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true, weighted: true });
    const s = startNode(input.graph);
    if (s === null) return t.finish();
    const n = t.ids().length;
    const edgeCount = t.edgeIds().length;

    const dist = new Map<string, number>([[s, 0]]);
    const parentEdge = new Map<string, string>();
    const queue: string[] = [s];
    const inQueue = new Set<string>([s]);
    const pops = new Map<string, number>();
    let relaxations = 0;
    let improvements = 0;
    let negativeCycle = false;

    const showQueue = (): void => {
      t.auxiliary(
        'queue',
        'array',
        queue.map((id) => t.label(id)),
      );
    };

    t.line(3).say(
      `Bellman-Ford relaxes every edge in every round, which is ${String((n - 1) * edgeCount)} ` +
        'attempts here — and almost all of them change nothing, because an edge can only ' +
        'improve anything if the distance at its tail has just moved. SPFA keeps a queue of ' +
        'exactly those nodes and tries only their out-edges.',
    );
    t.setNodeMeta(s, 'd', 0);
    t.highlightNode([s], 'active');
    showQueue();

    // No phase labels here, deliberately. The queue is the whole structure: there are no rounds
    // to be in the middle of, and a node can come off it at any point in the run. The per-edge
    // 'queued' / 'keep' markers this loop used to emit were step markers, not phases — on a
    // sparse draw they thinned out to between two and eight and the scrubber read
    // 'queued, keep, queued, keep', which names nothing. Bellman-Ford, which does have rounds,
    // labels them.
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      inQueue.delete(u);
      const seen = (pops.get(u) ?? 0) + 1;
      pops.set(u, seen);
      showQueue();

      // The start's first trip through the queue is its initialisation, not an improvement, so
      // it is not charged against the bound. Counting it made a one-node graph a negative cycle:
      // one node, no arcs, no improvement at all, and that single initial pop already satisfied
      // `1 >= 1`. For every larger graph the bound was already sound, which is why only n = 1
      // showed it.
      const charged = seen - (u === s ? 1 : 0);
      if (charged >= n) {
        negativeCycle = true;
        t.line(10)
          .say(
            `${t.label(u)} has been improved and re-queued ${plural(charged, 'time')}. A node ` +
              `cannot improve more than ${String(n - 1)} times unless going round some cycle ` +
              'keeps lowering the total, so there is a negative cycle and no shortest path exists.',
          )
          .highlightNode([u], 'error');
        break;
      }

      t.line(7)
        .say(
          `Take ${t.label(u)} off the queue; its distance is ${String(dist.get(u) ?? 0)}. Only ` +
            'its out-edges can be worth trying, because only its distance has changed since ' +
            'they were last looked at.',
        )
        .highlightNode([u], 'active');

      for (const nb of t.neighbors(u)) {
        const w = t.weight(nb.edgeId);
        const du = dist.get(u) ?? Infinity;
        const cur = dist.get(nb.to);
        relaxations++;
        t.line(11)
          .say(`Edge ${t.label(u)} → ${t.label(nb.to)} (weight ${String(w)}).`)
          .highlightEdge([nb.edgeId], 'compare');

        if (du + w < (cur ?? Infinity)) {
          improvements++;
          dist.set(nb.to, du + w);
          parentEdge.set(nb.to, nb.edgeId);
          t.line(12)
            .say(
              `${String(du)} + ${String(w)} = ${String(du + w)} beats ` +
                `${cur === undefined ? '∞' : String(cur)}. ${t.label(nb.to)} improves.`,
            )
            .setNodeMeta(nb.to, 'd', du + w);
          showTree(t, parentEdge);
          if (!inQueue.has(nb.to)) {
            queue.push(nb.to);
            inQueue.add(nb.to);
            t.line(14)
              .say(
                `${t.label(nb.to)} joins the queue, so its own out-edges will be tried later. ` +
                  'It is not added twice — once waiting, a second improvement is picked up when ' +
                  'its turn comes.',
              )
              .highlightNode([nb.to], 'compare');
          } else {
            t.line(14).say(`${t.label(nb.to)} is already waiting, so nothing is added.`);
          }
          showQueue();
        } else {
          t.line(12).say(
            `${String(du)} + ${String(w)} = ${String(du + w)} is no better than ` +
              `${cur === undefined ? '∞' : String(cur)}. Nothing to do.`,
          );
          showQueue();
        }
      }
      t.highlightEdge([], 'compare');
    }

    t.highlightNode([], 'active');
    t.highlightNode([], 'compare');
    const reached = [...dist.keys()];
    t.line(18)
      .say(
        negativeCycle
          ? 'The search stopped because a node kept improving, which only a negative cycle ' +
              'allows. Bellman-Ford finds the same thing with an extra pass at the end; SPFA ' +
              'notices it from the queue itself.'
          : `Done. ${plural(relaxations, 'edge')} tried, and ${String(improvements)} of them ` +
              `improved something. Relaxing every edge in every round, as Bellman-Ford does, ` +
              `would have ` +
              `been ${String((n - 1) * edgeCount)} attempts for the same answer — the queue is ` +
              'the only difference, and the worst case is still the same.',
      )
      .highlightNode(negativeCycle ? [] : reached, 'found');
    showTree(t, parentEdge);
    t.auxiliary('work', 'map', {
      'edges tried': relaxations,
      improvements,
      'Bellman-Ford would try': (n - 1) * edgeCount,
      'negative cycle': negativeCycle,
    });
    return t.finish();
  },
});
