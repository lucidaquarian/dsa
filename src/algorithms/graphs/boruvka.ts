import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { byEdgeIndex, Dsu, edgeLabel, paintComponents } from './mstShared';

const source = `function boruvka(graph: Graph): Edge[] {
  const dsu = new DisjointSet(graph.nodes.length);
  const mst: Edge[] = [];
  let components = graph.nodes.length;
  while (components > 1) {
    const cheapest = new Map<number, Edge>();
    for (const e of graph.edges) {
      const a = dsu.find(e.from), b = dsu.find(e.to);
      if (a === b) continue;
      for (const c of [a, b]) {
        if (!cheapest.has(c) || e.weight < cheapest.get(c)!.weight) cheapest.set(c, e);
      }
    }
    for (const e of cheapest.values()) {
      if (dsu.union(e.from, e.to)) { mst.push(e); components--; }
    }
  }
  return mst;
}
`;

const OPTS = { kinds: ['connected', 'complete'] as const, presets: ['classic-7'], weighted: true };

export const boruvka = defineAlgorithm({
  id: 'boruvka',
  name: "Borůvka's MST",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(E log V)', average: 'O(E log V)', worst: 'O(E log V)' },
    space: 'O(V)',
  },
  tags: ['mst', 'parallel-friendly', 'rounds', 'union-find'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false, weighted: true });
    const ids = t.ids();
    const dsu = new Dsu(ids);
    const mst: string[] = [];
    let total = 0;
    let components = ids.length;
    let round = 0;
    const better = (a: string, b: string) => t.weight(a) - t.weight(b) || byEdgeIndex(a, b);
    t.line(4)
      .say(
        `${components} components, one per node. Each round, every component grabs its cheapest outgoing edge.`,
      )
      .note('init');
    paintComponents(t, dsu.groups(ids));
    // Each round is two sweeps — survey every component's cheapest exit, then merge them all at
    // once — and the axis is marked with both halves.
    while (components > 1) {
      round++;
      const cheapest = new Map<string, string>();
      t.line(6)
        .say(`Round ${round}: find each component's cheapest edge to another component.`)
        .phase(`round ${round}`);
      t.auxiliary('round', 'map', { round, components });
      for (const id of t.edgeIds()) {
        const e = t.state.edges[id];
        if (!e) continue;
        const a = dsu.find(e.from);
        const b = dsu.find(e.to);
        if (a === b) continue;
        let changed = false;
        for (const c of [a, b]) {
          const cur = cheapest.get(c);
          if (cur === undefined || better(id, cur) < 0) {
            cheapest.set(c, id);
            changed = true;
          }
        }
        if (changed) {
          t.line(11)
            .say(
              `${edgeLabel(t, id)} is currently the cheapest exit for ${[a, b]
                .filter((c) => cheapest.get(c) === id)
                .map((c) => `${t.label(c)}'s component`)
                .join(' and ')}.`,
            )
            .highlightEdge([...new Set(cheapest.values())], 'compare');
        }
      }
      const picks = [...new Set(cheapest.values())];
      if (picks.length === 0) {
        t.line(14)
          .say('No component has an outgoing edge: the graph is disconnected. Stop.')
          .highlightEdge([], 'compare');
        break;
      }
      t.line(14)
        .say(`Add the ${picks.length} chosen edge${picks.length === 1 ? '' : 's'} and merge.`)
        .phase('merge');
      t.highlightEdge(picks, 'compare');
      for (const id of picks) {
        const e = t.state.edges[id];
        if (!e) continue;
        if (dsu.union(e.from, e.to)) {
          mst.push(id);
          total += e.weight ?? 1;
          components--;
          t.line(15)
            .say(
              `Merge along ${edgeLabel(t, id)}. Total ${total}, ${components} component${components === 1 ? '' : 's'} left.`,
            )
            .highlightEdge(mst, 'found');
          paintComponents(t, dsu.groups(ids));
        } else {
          t.line(15)
            .say(`${edgeLabel(t, id)} was chosen twice; it already merged its components.`)
            .note('dup');
        }
      }
      t.highlightEdge([], 'compare');
      t.auxiliary('mst', 'map', { edges: mst.length, total });
    }
    t.line(18)
      .say(
        `Done in ${round} round${round === 1 ? '' : 's'}. ${
          components === 1
            ? `Minimum spanning tree weight: ${total}.`
            : `${components} components remain, so this is a minimum spanning forest of weight ${total}.`
        }`,
      )
      .auxiliary('mst', 'map', { edges: mst.length, total, rounds: round });
    return t.finish();
  },
});
