import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { specEdges, totalWeight, treePath } from './mstExtra';
import { byEdgeIndex, Dsu, edgeLabel } from './mstShared';

const source = `function secondBestMst(g: Graph): number {
  const tree = kruskal(g);
  const base = weight(tree);
  let best = Infinity;
  for (const f of g.edges) {
    if (tree.has(f)) continue;
    const path = treePath(tree, f.from, f.to);
    let heaviest = path[0];
    for (const e of path) if (e.weight > heaviest.weight) heaviest = e;
    const swapped = base - heaviest.weight + f.weight;
    if (swapped < best) best = swapped;
  }
  return best;
}
`;

const OPTS = { kinds: ['connected'] as const, presets: ['classic-7'], weighted: true };

export const secondBestMst = defineAlgorithm({
  id: 'second-best-mst',
  name: 'Second-best spanning tree',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(E log E + VE)', average: 'O(E log E + VE)', worst: 'O(E log E + VE)' },
    space: 'O(V + E)',
  },
  tags: ['mst', 'cycle-property', 'swap', 'kruskal'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], presets: OPTS.presets, weighted: true }),
  run(input: GraphInput) {
    const spec = { ...input.graph, weighted: true, directed: false };
    const t = GraphTracer.fromSpec(spec);
    const edges = specEdges(spec);
    const n = spec.nodes.length;
    if (n < 3 || edges.length < n) {
      t.line(13).say('Too few edges for a second spanning tree to exist.').note('none');
      return t.finish();
    }

    // ---- the minimum spanning tree, by Kruskal ------------------------------------------------
    const dsu = new Dsu(spec.nodes.map((node) => node.id));
    const tree: string[] = [];
    // Two phases: Kruskal builds the tree, then every edge left out is tried in its place.
    t.line(2).say('Build the minimum spanning tree first: cheapest edge that joins two pieces.');
    t.highlightEdge([], 'path');
    t.line(2).phase('the tree');
    for (const e of [...edges].sort((a, b) => a.weight - b.weight || byEdgeIndex(a.id, b.id))) {
      if (dsu.union(e.from, e.to)) {
        tree.push(e.id);
        t.line(2)
          .say(`Take ${edgeLabel(t, e.id)}: it joins two pieces that were apart.`)
          .highlightEdge([...tree], 'path');
      } else {
        t.line(2)
          .say(`Skip ${edgeLabel(t, e.id)}: both ends are already joined.`)
          .highlightEdge([e.id], 'muted');
      }
    }
    t.highlightEdge([], 'muted');
    const inTree = new Set(tree);
    const base = totalWeight(spec, tree);
    const spare = edges.filter((e) => !inTree.has(e.id));
    t.line(3)
      .say(
        `The tree weighs ${String(base)}. Every other spanning tree is this one with at least ` +
          `one edge swapped, so try each of the ${plural(spare.length, 'edge')} left out.`,
      )
      .highlightEdge([...tree], 'path');
    t.line(3).phase('swaps');

    // ---- each left-out edge closes one cycle; drop the heaviest edge on it --------------------
    let best = Number.POSITIVE_INFINITY;
    let bestAdd = '';
    let bestDrop = '';
    let scans = 0;
    for (const f of spare) {
      const path = treePath(spec, tree, f.from, f.to);
      if (!path) continue;
      scans++;
      t.line(5)
        .say(
          `Put ${edgeLabel(t, f.id)} back. It closes one cycle with the tree path ` +
            `${path.nodes.map((id) => t.label(id)).join(' – ')}.`,
        )
        .highlightEdge([...tree], 'path');
      t.highlightEdge(path.edges, 'active');
      t.highlightEdge([f.id], 'compare');
      t.highlightNode(path.nodes, 'visited');
      const swapped = base - path.heaviest.weight + f.weight;
      // `treePath` maximises over the tree path only, which is the cycle minus f, and it takes
      // the first maximum — so neither "the heaviest edge on that cycle" (f is usually heavier)
      // nor a unique heaviest (two tree edges can tie) is a claim this computes.
      t.line(9)
        .say(
          `No tree edge on that cycle is heavier than ${edgeLabel(t, path.heaviest.id)}, and ` +
            `${edgeLabel(t, f.id)} is at least as heavy as that: a lighter edge outside the ` +
            `tree would have made this swap beat the minimum. Drop ` +
            `${edgeLabel(t, path.heaviest.id)} and the tree weighs ${String(base)} − ` +
            `${String(path.heaviest.weight)} + ${String(f.weight)} = ${String(swapped)}.`,
        )
        .highlightEdge([path.heaviest.id], 'swap');
      if (swapped < best) {
        best = swapped;
        bestAdd = f.id;
        bestDrop = path.heaviest.id;
        // Not a note: "the cheapest so far" is a running minimum that can change at any step of
        // the swaps pass, so on the axis it reads as a step marker beside the two phases — and
        // one per improvement would eventually push the count past what the axis will label.
        t.line(11)
          .say(`${String(swapped)} is the cheapest second tree so far.`)
          .highlightEdge([f.id], 'compare');
      }
    }

    // ---- the answer ---------------------------------------------------------------------------
    t.highlightEdge([], 'active');
    t.highlightEdge([], 'compare');
    t.highlightEdge([], 'swap');
    t.highlightNode([], 'visited');
    if (bestAdd === '') {
      t.line(13).say('No edge outside the tree, so there is no second spanning tree.').note('none');
      return t.finish();
    }
    const second = [...tree.filter((id) => id !== bestDrop), bestAdd];
    t.line(13)
      .say(
        `Second-best spanning tree: swap ${edgeLabel(t, bestDrop)} out for ` +
          `${edgeLabel(t, bestAdd)}, weight ${String(best)} against the minimum ${String(base)}. ` +
          `${plural(scans, 'cycle')} walked, where rebuilding the tree once per tree edge would ` +
          `have meant ${plural(tree.length, 'rebuild')}.`,
      )
      .highlightEdge(second, 'found');
    t.highlightEdge([bestDrop], 'error');
    t.auxiliary('weights', 'map', {
      best: base,
      second: best,
      cycles: scans,
      rebuilds: tree.length,
    });
    return t.finish();
  },
});
