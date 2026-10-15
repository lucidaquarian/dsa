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
    // The phases are the levels: the queue holds distance d then distance d + 1 and never both
    // out of order, so the run is a walk out from the start one ring at a time.
    //
    // The labels are bounded where the input is not. How many levels there are is the start
    // node's eccentricity, and the schema bounds the node count, not the distances: a twelve-node
    // path is eleven levels, past the eight the axis will label, so the ticks would vanish on
    // exactly the runs that take longest to follow. Past the seventh, one label stands for the
    // rest. At the other end, a graph whose every node is one hop from the start has a single
    // level and no phase structure to show, and the axis is then plain by the same rule.
    const DEEPEST_LABELLED = 7;
    let level = 0;
    let deepLabelled = false;
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      const d = dist.get(u) ?? 0;
      const opens = d > level;
      if (opens) level = d;
      t.line(5)
        .say(`Dequeue ${t.label(u)} (distance ${d}).`)
        .pointer('u', u);
      if (opens && (d <= DEEPEST_LABELLED || !deepLabelled)) {
        if (d > DEEPEST_LABELLED) deepLabelled = true;
        t.line(5)
          .say(
            `${t.label(u)} is the first node at distance ${String(d)}: everything nearer the ` +
              'start is already off the queue, which is what makes this a walk outwards one ' +
              'ring at a time.',
          )
          .phase(
            d <= DEEPEST_LABELLED ? `level ${String(d)}` : `level ${String(DEEPEST_LABELLED + 1)}+`,
          );
      }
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
