import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function bridges(graph: Graph): Edge[] {
  const disc = new Map<Node, number>(), low = new Map<Node, number>();
  const found: Edge[] = [];
  let time = 0;
  const dfs = (u: Node, incoming: Edge | null) => {
    disc.set(u, time); low.set(u, time); time++;
    for (const [e, v] of graph.edgesFrom(u)) {
      if (e === incoming) continue;                      // do not walk back along it
      if (disc.has(v)) {
        low.set(u, Math.min(low.get(u), disc.get(v)));   // back edge
        continue;
      }
      dfs(v, e);
      low.set(u, Math.min(low.get(u), low.get(v)));
      if (low.get(v) > disc.get(u)) found.push(e);       // nothing below reaches back up
    }
  };
  for (const s of graph.nodes) if (!disc.has(s)) dfs(s, null);
  return found;
}
`;

const OPTS = {
  kinds: ['connected', 'tree', 'cycle', 'disconnected'] as const,
  presets: ['classic-7'],
};

export const bridges = defineAlgorithm({
  id: 'bridges',
  name: 'Bridges (cut edges)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['connectivity', 'undirected', 'low-link', 'dfs', 'cut-edge'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    /** Bridges as they are found, with the endpoints so they can be named at the end. */
    const found: { edgeId: string; from: string; to: string }[] = [];
    const ids = () => found.map((b) => b.edgeId);
    let time = 0;

    t.line(2)
      .say('An edge is a bridge when it is the only way between the two sides of it.')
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

      for (const { edgeId, to: v } of t.neighbors(u)) {
        if (edgeId === incoming) {
          t.line(8).say('That is the edge we arrived on: skip it.').note('incoming');
          continue;
        }
        t.line(7)
          .say(`Edge ${t.label(u)} – ${t.label(v)}.`)
          .highlightEdge([edgeId], 'compare');
        if (disc.has(v)) {
          const next = Math.min(low.get(u) ?? 0, disc.get(v) ?? 0);
          const changed = next !== low.get(u);
          low.set(u, next);
          t.line(10)
            .say(
              `${t.label(v)} is already discovered: a back edge` +
                (changed ? `, so ${t.label(u)} reaches back to ${String(next)}.` : '.'),
            )
            .setNodeMeta(u, 'low', next);
          continue;
        }
        t.line(13)
          .say(`${t.label(v)} is new: go deeper.`)
          .note('recurse');
        dfs(v, edgeId);
        const next = Math.min(low.get(u) ?? 0, low.get(v) ?? 0);
        low.set(u, next);
        t.pointer('u', u);
        t.line(14)
          .say(
            `Back at ${t.label(u)}: ${t.label(v)}'s side reaches back to ${String(low.get(v) ?? 0)}.`,
          )
          .setNodeMeta(u, 'low', next);
        if ((low.get(v) ?? 0) > (disc.get(u) ?? 0)) {
          found.push({ edgeId, from: u, to: v });
          t.line(15)
            .say(
              `Nothing under ${t.label(v)} reaches ${t.label(u)} or above, so ${t.label(u)} – ${t.label(v)} is a bridge.`,
            )
            .highlightEdge(ids(), 'error');
        } else {
          t.line(15)
            .say(
              `${t.label(v)}'s side reaches ${t.label(u)} or above by another route, so this edge is not a bridge.`,
            )
            .note('safe');
          t.highlightEdge(ids(), 'error');
        }
      }
    };

    for (const s of t.ids()) {
      if (disc.has(s)) continue;
      t.line(18)
        .say(`Start from ${t.label(s)}.`)
        .note('root');
      dfs(s, null);
    }

    t.pointer('u', null);
    t.highlightEdge([], 'compare');
    const names = found.map((b) => `${t.label(b.from)}–${t.label(b.to)}`);
    t.line(19)
      .say(
        found.length === 0
          ? 'No bridges: every edge sits on a cycle, so the graph survives losing any one of them.'
          : `${found.length} bridge${found.length === 1 ? '' : 's'}: ${names.join(', ')}. ` +
              'Losing any one of them splits the graph.',
      )
      .highlightEdge(ids(), 'error');
    // Chained to the same line: an event with no line leaves the code panel pointing nowhere.
    t.line(19).auxiliary('bridges', 'set', names);
    return t.finish();
  },
});
