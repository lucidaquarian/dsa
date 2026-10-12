import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function articulationPoints(graph: Graph): Set<Node> {
  const disc = new Map<Node, number>(), low = new Map<Node, number>();
  const cut = new Set<Node>();
  let time = 0;
  const dfs = (u: Node, incoming: Edge | null) => {
    disc.set(u, time); low.set(u, time); time++;
    let children = 0;
    for (const [e, v] of graph.edgesFrom(u)) {
      if (e === incoming) continue;              // the edge we came in on, not every edge to it
      if (disc.has(v)) {
        low.set(u, Math.min(low.get(u), disc.get(v)));   // back edge
        continue;
      }
      children++;
      dfs(v, e);
      low.set(u, Math.min(low.get(u), low.get(v)));
      if (incoming !== null && low.get(v) >= disc.get(u)) cut.add(u);
    }
    if (incoming === null && children > 1) cut.add(u);    // the root rule
  };
  for (const s of graph.nodes) if (!disc.has(s)) dfs(s, null);
  return cut;
}
`;

const OPTS = {
  kinds: ['connected', 'tree', 'cycle', 'disconnected'] as const,
  presets: ['classic-7'],
};

export const articulationPoints = defineAlgorithm({
  id: 'articulation-points',
  name: 'Articulation points',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['connectivity', 'undirected', 'low-link', 'dfs', 'cut-vertex'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    const cut = new Set<string>();
    let time = 0;

    t.line(2)
      .say(
        'A node is a cut vertex when removing it would split the graph into more pieces. Each node ' +
          'records when it was discovered and how far back its branches can reach.',
      )
      .note('start');

    const dfs = (u: string, incoming: string | null): void => {
      disc.set(u, time);
      low.set(u, time);
      time += 1;
      t.setNodeMeta(u, 'd', disc.get(u) ?? 0);
      t.line(6)
        .say(`${t.label(u)} is discovered at ${String(disc.get(u))}.`)
        .setNodeMeta(u, 'low', low.get(u) ?? 0);
      t.pointer('u', u);
      t.visit(u);
      let children = 0;

      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (edgeId === incoming) {
          // The edge, not the node: a second edge to the same neighbour is a real back edge.
          t.line(9).say('That is the edge we arrived on: skip it.').note('incoming');
          continue;
        }
        t.line(8)
          .say(`Edge ${t.label(u)} – ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (disc.has(v)) {
          const next = Math.min(low.get(u) ?? 0, disc.get(v) ?? 0);
          const changed = next !== low.get(u);
          low.set(u, next);
          t.line(11)
            .say(
              `${t.label(v)} is already discovered, so this is a back edge: ` +
                (changed
                  ? `${t.label(u)} can reach as far back as ${String(next)}.`
                  : `${t.label(u)} already reached back that far.`),
            )
            .setNodeMeta(u, 'low', next);
          continue;
        }
        children += 1;
        t.line(15)
          .say(`${t.label(v)} is new: go deeper.`)
          .note('recurse');
        dfs(v, edgeId);
        const next = Math.min(low.get(u) ?? 0, low.get(v) ?? 0);
        low.set(u, next);
        t.pointer('u', u);
        t.line(16)
          .say(
            `Back at ${t.label(u)}: the branch through ${t.label(v)} reaches back to ${String(low.get(v) ?? 0)}.`,
          )
          .setNodeMeta(u, 'low', next);
        if (incoming !== null && (low.get(v) ?? 0) >= (disc.get(u) ?? 0)) {
          cut.add(u);
          t.line(17)
            .say(
              `${t.label(v)}'s branch cannot reach above ${t.label(u)}, so removing ${t.label(u)} would cut it off.`,
            )
            .highlightNode([...cut], 'error');
        } else if (incoming !== null) {
          t.line(17)
            .say(
              `${t.label(v)}'s branch reaches above ${t.label(u)}, so ${t.label(u)} is not needed to hold it on.`,
            )
            .note('safe');
        }
      }

      if (incoming === null && children > 1) {
        cut.add(u);
        t.line(19)
          .say(
            `${t.label(u)} is a root with ${String(children)} separate branches, so it holds them together.`,
          )
          .highlightNode([...cut], 'error');
      }
      t.highlightEdge([], 'compare');
    };

    for (const s of t.ids()) {
      if (disc.has(s)) continue;
      t.line(21)
        .say(`Start from ${t.label(s)}.`)
        .note('root');
      dfs(s, null);
    }

    t.pointer('u', null);
    const names = [...cut].map((id) => t.label(id));
    t.line(22)
      .say(
        cut.size === 0
          ? 'No cut vertices: removing any one node leaves the rest as connected as it was.'
          : `Cut vertices: ${names.join(', ')}. Removing any one of them breaks the graph apart.`,
      )
      .auxiliary('cut vertices', 'set', names);
    t.line(22).highlightEdge([], 'compare');
    return t.finish();
  },
});
