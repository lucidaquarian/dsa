import { plural } from '@/engine/describe';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, EventMap, PanelEvent } from '@/engine/trace';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function transpose(g: Graph): Graph {
  const t = emptyGraphLike(g);
  for (const { from, to } of g.edges) t.addEdge(to, from);   // every arrow reversed
  return t;
}

// The degree sequence is a signature of the shape, not of the labels.
function degrees(g: Graph): { in: number[]; out: number[] } {
  // in-degree in the transpose is out-degree in the original, and vice versa
}
`;

const OPTS = {
  kinds: ['connected', 'dag'] as const,
  presets: ['classic-7'],
  directed: true,
  weighted: false,
  size: { min: 4, max: 7, default: 6 },
};
const GRAPH = 'graph';
const TABLE = 'degrees';

export const graphTranspose = defineAlgorithm({
  id: 'graph-transpose',
  name: 'Transpose and degree sequences',
  category: 'graph',
  structure: 'composite',
  complexity: {
    time: { best: 'O(V + E)', average: 'O(V + E)', worst: 'O(V + E)' },
    space: 'O(V + E)',
  },
  tags: ['transpose', 'degree', 'structure'],
  source: { ts: source },
  inputSchema: graphSchema({ ...OPTS, kinds: [...OPTS.kinds] }),
  generateInput: (seed) => generateGraphInput(seed, { ...OPTS, kinds: [...OPTS.kinds] }),
  run(input: GraphInput) {
    const spec = { ...input.graph, directed: true, weighted: false };
    const ids = spec.nodes.map((n) => n.id);
    const labels = spec.nodes.map((n) => n.label ?? n.id);
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i] as const));

    const outDeg = ids.map(() => 0);
    const inDeg = ids.map(() => 0);
    for (const e of spec.edges) {
      const a = index.get(e.from);
      const b = index.get(e.to);
      if (a === undefined || b === undefined) continue;
      outDeg[a] = (outDeg[a] ?? 0) + 1;
      inDeg[b] = (inDeg[b] ?? 0) + 1;
    }

    const grid = createGridSnapshot(2, n, {
      rowLabels: ['out', 'in'],
      colLabels: labels,
    });
    grid.cells = [ids.map((_, i) => outDeg[i] ?? 0), ids.map((_, i) => inDeg[i] ?? 0)];

    const t = CompositeTracer.of(
      [
        { name: GRAPH, kind: 'graph', title: 'Graph', state: createGraphSnapshot(spec) },
        { name: TABLE, kind: 'grid', title: 'Degrees', state: grid },
      ],
      { weights: [3, 2] },
    );
    const g = (event: EventMap['graph']): PanelEvent => ({ name: GRAPH, kind: 'graph', event });
    const m = (event: EventMap['grid']): PanelEvent => ({ name: TABLE, kind: 'grid', event });

    // Both emitted rather than merely armed: each was overwritten by the next thing to arm a
    // step, so neither opening sentence was ever read.
    t.line(2)
      .say(
        'The transpose reverses every edge and changes nothing else — same nodes, same count ' +
          'of edges, every arrow turned round. It answers questions the original cannot: "who ' +
          'points at me?" is a walk through the transpose, and running a search on it explores ' +
          'a node’s ancestors rather than its descendants.',
      )
      .note('every arrow turned round');
    // The table marked while the sentence is about it. Not a note: the degrees are already in
    // the opening snapshot, so this step announces rather than does, and a label here would sit
    // a step from the axis's left end and leave the reversal pass — most of the run — unnamed.
    t.line(8)
      .say(
        `Before reversing, count the degrees. Out-degree is how many edges leave a node, ` +
          `in-degree how many arrive. Across the whole graph both sums equal the number of ` +
          `edges, because every edge is counted once at each end.`,
      )
      .panels(
        m({
          type: 'highlightCell',
          cells: ids.flatMap((_, i): CellRef[] => [
            [0, i],
            [1, i],
          ]),
          style: 'compare',
        }),
      );

    // Two phases: the reversal pass, one step per edge, and then the row swap that stands for it.
    let reversed = 0;
    t.line(3).phase('reverse');
    // createGraphSnapshot names edges by their position in the spec, so the id is the index.
    spec.edges.forEach((e, edgeIndex) => {
      const a = index.get(e.from);
      const b = index.get(e.to);
      if (a === undefined || b === undefined) return;
      reversed++;
      t.line(3)
        .say(`Reverse ${labels[a]} → ${labels[b]}, so it becomes ${labels[b]} → ${labels[a]}.`)
        .panels(
          g({ type: 'highlightEdge', ids: [`e${String(edgeIndex)}`], style: 'swap' }),
          g({ type: 'highlightNode', ids: [e.from, e.to], style: 'compare' }),
          m({
            type: 'highlightCell',
            cells: [
              [0, a],
              [1, b],
            ],
            style: 'compare',
          }),
        );
    });

    /**
     * The transposed graph is drawn by swapping the two degree rows rather than redrawing the
     * edges: the renderer takes its arrows from the snapshot the page was built with, and a
     * reversal is not an event the graph reducer has. The table is where the change is legible
     * anyway — the whole point is that in and out trade places.
     */
    t.line(9)
      .say(
        'Reversing every edge swaps the two rows exactly. In-degree in the transpose is ' +
          'out-degree in the original, and the other way round, which is the quickest way to ' +
          'see that the transpose of the transpose is the graph you started with.',
      )
      .panels(
        ...ids.map((_, i) => m({ type: 'setCell', row: 0, col: i, value: inDeg[i] ?? 0 })),
        ...ids.map((_, i) => m({ type: 'setCell', row: 1, col: i, value: outDeg[i] ?? 0 })),
        g({ type: 'highlightEdge', ids: [], style: 'swap' }),
        g({ type: 'highlightNode', ids: [], style: 'compare' }),
        m({ type: 'highlightCell', cells: [], style: 'compare' }),
      );
    t.line(9).phase('the swap');

    const sorted = [...outDeg].sort((a, b) => b - a);
    const sinks = ids.filter((_, i) => (outDeg[i] ?? 0) === 0).length;
    const sources = ids.filter((_, i) => (inDeg[i] ?? 0) === 0).length;
    // This step runs after the swap above, so row 0 ("out") now holds the transpose's
    // out-degrees and `sorted` — built from the original's — is the contents of row 1. Both the
    // sentence and the marked cells have to be read in those terms: a source is a zero in row 0
    // and a sink a zero in row 1, which is also why the two sets of cells are marked separately.
    const marked = sources + sinks;
    t.line(8)
      .say(
        `Largest first, the out-degrees of the graph you started with are ${sorted.join(', ')} ` +
          `— a signature of the shape rather than of the labels, so two graphs drawn ` +
          `differently but built the same way share it. Since the swap those same numbers sit ` +
          `in the row marked "in", in node order: an edge out of a node in the original is an ` +
          `edge into it in the transpose. ` +
          (marked === 0
            ? 'Every node here has something arriving and something leaving, so there is no ' +
              'source or sink to mark.'
            : `The original's ${plural(sources, 'source')} with nothing arriving and ` +
              `${plural(sinks, 'sink')} with nothing leaving are the zeroes marked here, and ` +
              `in the transpose they trade roles too.`),
      )
      .panels(
        m({
          type: 'highlightCell',
          cells: [
            ...ids.flatMap((_, i) => ((inDeg[i] ?? 0) === 0 ? [[0, i] as [number, number]] : [])),
            ...ids.flatMap((_, i) => ((outDeg[i] ?? 0) === 0 ? [[1, i] as [number, number]] : [])),
          ],
          style: 'found',
        }),
      );
    t.auxiliary('shape', 'map', {
      nodes: n,
      edges: reversed,
      'out-degrees': sorted.join(' '),
      sources,
      sinks,
    });
    return t.finish();
  },
});
