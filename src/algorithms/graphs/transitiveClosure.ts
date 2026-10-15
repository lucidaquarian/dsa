import { plural } from '@/engine/describe';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function transitiveClosure(n: number, edge: boolean[][]): boolean[][] {
  const reach = edge.map((row) => row.slice());
  for (let i = 0; i < n; i++) reach[i][i] = true;   // every node reaches itself
  for (let k = 0; k < n; k++)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (reach[i][k] && reach[k][j]) reach[i][j] = true;
  return reach;                                     // Warshall's algorithm
}
`;

const OPTS = {
  kinds: ['connected', 'dag'] as const,
  presets: ['classic-7'],
  directed: true,
  weighted: false,
  // Seven, not six: the page offers the classic-7 preset, and a page has to accept the graph
  // its own dropdown sets. Its sibling floyd-warshall shows the same matrix at seven.
  size: { min: 3, max: 7, default: 5 },
};
const GRAPH = 'graph';
const MATRIX = 'matrix';

const mark = (v: boolean): CellValue => (v ? 1 : 0);

export const transitiveClosure = defineAlgorithm({
  id: 'transitive-closure',
  name: 'Transitive closure (Warshall)',
  category: 'graph',
  structure: 'composite',
  complexity: { time: { best: 'O(V³)', average: 'O(V³)', worst: 'O(V³)' }, space: 'O(V²)' },
  tags: ['reachability', 'all-pairs', 'matrix'],
  source: { ts: source },
  inputSchema: graphSchema({ ...OPTS, kinds: [...OPTS.kinds] }),
  generateInput: (seed) => generateGraphInput(seed, { ...OPTS, kinds: [...OPTS.kinds] }),
  run(input: GraphInput) {
    const spec = { ...input.graph, weighted: false };
    const ids = spec.nodes.map((n) => n.id);
    const labels = spec.nodes.map((n) => n.label ?? n.id);
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i] as const));

    /** Direct edges only, plus the diagonal: a node reaches itself by going nowhere. */
    const reach: boolean[][] = ids.map((_, i) => ids.map((__, j) => i === j));
    for (const e of spec.edges) {
      const a = index.get(e.from);
      const b = index.get(e.to);
      if (a === undefined || b === undefined) continue;
      const row = reach[a];
      if (row) row[b] = true;
      if (!spec.directed) {
        const rb = reach[b];
        if (rb) rb[a] = true;
      }
    }
    // Ordered pairs, not edges: for an undirected input the loop above marks both cells, so an
    // edge drawn once counts twice here. That is the right unit for the closing comparison —
    // it is the matrix the reader is watching fill — but it must not be called an edge count.
    const direct = reach.flat().filter(Boolean).length;

    const grid = createGridSnapshot(n, n, { rowLabels: labels, colLabels: labels });
    grid.cells = reach.map((row) => row.map(mark));
    const t = CompositeTracer.of(
      [
        { name: GRAPH, kind: 'graph', title: 'Graph', state: createGraphSnapshot(spec) },
        { name: MATRIX, kind: 'grid', title: 'reach[i][j] — can i get to j?', state: grid },
      ],
      { weights: [2, 3] },
    );
    const g = (event: EventMap['graph']): PanelEvent => ({ name: GRAPH, kind: 'graph', event });
    const m = (event: EventMap['grid']): PanelEvent => ({ name: MATRIX, kind: 'grid', event });

    const kCells = (k: number): CellRef[] => {
      const cells: CellRef[] = [];
      for (let x = 0; x < n; x++) {
        cells.push([k, x]);
        if (x !== k) cells.push([x, k]);
      }
      return cells;
    };

    // Both emitted rather than merely armed: each was overwritten by the next thing to arm a
    // step, so neither opening sentence was ever read.
    t.line(2)
      .say(
        'Which nodes can reach which, by any path at all. Running a search from every node ' +
          'answers it in O(V·(V + E)). Warshall’s algorithm is the same triple loop as ' +
          'Floyd-Warshall with the arithmetic thrown away: there are no distances to add and ' +
          'compare, only "is there a route", so plus becomes and, and less-than becomes or.',
      )
      .note('reachability, not distance');
    // The diagonal, marked while the sentence is about it. Not a note: this is the second of the
    // two opening sentences, and an opening label sits where the axis's left end already is —
    // the first one escapes the drop at step 1 only by being first. The axis is the `via` rounds
    // below, and on a seven-node graph there are seven of them, which is the whole of its budget.
    t.line(3)
      .say(
        'Start from the direct edges, and set the diagonal: every node reaches itself by going ' +
          'nowhere. That is not a special case bolted on — it is what makes a path of length ' +
          'zero count, and without it a node with no self-loop would be unreachable from itself.',
      )
      .panels(
        m({
          type: 'highlightCell',
          cells: ids.map((_, i): CellRef => [i, i]),
          style: 'visited',
        }),
      );

    let added = 0;
    // One phase per round of the outer loop: `via C` is the round that allows routes through C.
    for (let k = 0; k < n; k++) {
      const kid = ids[k] ?? '';
      t.line(4)
        .say(
          `k = ${labels[k]}: allow routes that pass through ${labels[k]}. Anything that reaches ` +
            `it, joined to anything it reaches, is now connected.`,
        )
        .panels(
          g({ type: 'highlightNode', ids: [kid], style: 'active' }),
          m({ type: 'highlightCell', cells: kCells(k), style: 'visited' }),
          m({ type: 'pointer', name: 'k', cell: [k, k] }),
        );
      t.line(4).phase(`via ${labels[k] ?? ''}`);

      for (let i = 0; i < n; i++) {
        if (i === k) continue;
        if (!(reach[i]?.[k] ?? false)) continue;
        for (let j = 0; j < n; j++) {
          if (j === k) continue;
          if (!(reach[k]?.[j] ?? false)) continue;
          if (reach[i]?.[j] ?? false) continue;
          const row = reach[i];
          if (!row) continue;
          row[j] = true;
          added++;
          t.line(7)
            .say(
              `${labels[i]} reaches ${labels[k]}, and ${labels[k]} reaches ${labels[j]}, so ` +
                `${labels[i]} reaches ${labels[j]}. No route is traced out — the two halves ` +
                'already known are enough.',
            )
            .panels(
              m({ type: 'setCell', row: i, col: j, value: 1 }),
              m({ type: 'highlightCell', cells: [[i, j]], style: 'found' }),
              m({
                type: 'dependency',
                target: [i, j],
                sources: [
                  [i, k],
                  [k, j],
                ],
              }),
            );
        }
      }
    }

    const pairs = reach
      .flatMap((row, i) => row.map((v, j) => (i !== j && v ? 1 : 0)))
      .reduce<number>((a, b) => a + b, 0);
    t.line(8)
      .say(
        `Every route is now recorded. ${plural(pairs, 'ordered pair')} of distinct nodes are ` +
          `connected by some path, up from the ${plural(direct - n, 'pair')} a single edge ` +
          `joined to begin with, and ${plural(added, 'entry', 'entries')} ` +
          `${added === 1 ? 'was' : 'were'} filled in by composition alone — without a single ` +
          'path being walked.',
      )
      .panels(
        g({ type: 'highlightNode', ids: [], style: 'active' }),
        m({ type: 'highlightCell', cells: [], style: 'visited' }),
        // The run is over, so there is no current k for the marker to be pointing at.
        m({ type: 'pointer', name: 'k', cell: null }),
        m({
          type: 'highlightCell',
          cells: reach.flatMap((row, i) => row.flatMap((v, j): CellRef[] => (v ? [[i, j]] : []))),
          style: 'found',
        }),
      );
    t.auxiliary('closure', 'map', {
      nodes: n,
      'joined by one edge': direct - n,
      'reachable pairs': pairs,
      'added by composition': added,
    });
    return t.finish();
  },
});
