import { createGridSnapshot } from '@/engine/reducers/grid';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function floydWarshall(n: number, w: number[][]): number[][] {
  const dist = w.map((row) => row.slice());
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (dist[i][k] + dist[k][j] < dist[i][j]) {
          dist[i][j] = dist[i][k] + dist[k][j];
        }
      }
    }
  }
  return dist;
}
`;

const OPTS = {
  kinds: ['connected', 'dag'] as const,
  presets: ['classic-7'],
  directed: true,
  weighted: true,
  size: { min: 3, max: 7, default: 5 },
};
const GRAPH = 'graph';
const MATRIX = 'matrix';

/** Initial weight matrix: 0 on the diagonal, edge weight, or Infinity. */
export function weightMatrix(spec: GraphInput['graph']): number[][] {
  const ids = spec.nodes.map((n) => n.id);
  const index = new Map(ids.map((id, i) => [id, i] as const));
  const m = ids.map((_, i) => ids.map((__, j) => (i === j ? 0 : Infinity)));
  for (const e of spec.edges) {
    const a = index.get(e.from);
    const b = index.get(e.to);
    if (a === undefined || b === undefined) continue;
    const w = spec.weighted ? (e.weight ?? 1) : 1;
    const row = m[a];
    if (row && w < (row[b] ?? Infinity)) row[b] = w;
    if (!spec.directed) {
      const rb = m[b];
      if (rb && w < (rb[a] ?? Infinity)) rb[a] = w;
    }
  }
  return m;
}

const show = (v: number): CellValue => (v === Infinity ? '∞' : v);

export const floydWarshall = defineAlgorithm({
  id: 'floyd-warshall',
  name: 'Floyd-Warshall (all pairs)',
  category: 'graph',
  structure: 'composite',
  complexity: { time: { best: 'O(V³)', average: 'O(V³)', worst: 'O(V³)' }, space: 'O(V²)' },
  tags: ['shortest-path', 'all-pairs', 'dynamic-programming', 'matrix'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    presets: OPTS.presets,
    directed: true,
    weighted: true,
    size: OPTS.size,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      presets: OPTS.presets,
      directed: true,
      weighted: true,
      size: OPTS.size,
    }),
  run(input: GraphInput) {
    const spec = { ...input.graph, weighted: true };
    const ids = spec.nodes.map((n) => n.id);
    const labels = spec.nodes.map((n) => n.label ?? n.id);
    const n = ids.length;
    const dist = weightMatrix(spec);
    const grid = createGridSnapshot(n, n, { rowLabels: labels, colLabels: labels });
    grid.cells = dist.map((row) => row.map(show));
    const t = CompositeTracer.of(
      [
        { name: GRAPH, kind: 'graph', title: 'Graph', state: createGraphSnapshot(spec) },
        { name: MATRIX, kind: 'grid', title: 'dist[i][j]', state: grid },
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
    t.line(2)
      .say('Start from the weight matrix: 0 on the diagonal, edge weights, ∞ elsewhere.')
      .note('init');
    let updates = 0;
    // The phases are the k rounds: each one lets every pair route through one more node.
    for (let k = 0; k < n; k++) {
      const kid = ids[k] ?? '';
      t.line(3)
        .say(
          `k = ${labels[k]}: allow paths that pass through ${labels[k]}. Its row and column are the ingredients.`,
        )
        .panels(
          g({ type: 'highlightNode', ids: [kid], style: 'active' }),
          m({ type: 'highlightCell', cells: kCells(k), style: 'visited' }),
          m({ type: 'pointer', name: 'k', cell: [k, k] }),
        );
      t.line(3)
        .say(
          `Only pairs outside row ${labels[k]} and column ${labels[k]} can move in this round: ` +
            `those two are what every comparison reads, and neither of them changes while ` +
            `${labels[k]} is the node being allowed.`,
        )
        .phase(`via ${labels[k] ?? ''}`);
      for (let i = 0; i < n; i++) {
        if (i === k) continue;
        for (let j = 0; j < n; j++) {
          if (j === k || j === i) continue;
          const via = (dist[i]?.[k] ?? Infinity) + (dist[k]?.[j] ?? Infinity);
          const cur = dist[i]?.[j] ?? Infinity;
          const viaText = via === Infinity ? '∞' : String(via);
          t.line(6)
            .say(
              `dist[${labels[i]}][${labels[j]}]: is ${show(dist[i]?.[k] ?? Infinity)} + ${show(dist[k]?.[j] ?? Infinity)} = ${viaText} less than ${show(cur)}?`,
            )
            .panels(
              m({
                type: 'dependency',
                target: [i, j],
                sources: [
                  [i, k],
                  [k, j],
                ],
              }),
              g({ type: 'highlightNode', ids: [ids[i] ?? '', ids[j] ?? ''], style: 'compare' }),
            );
          if (via < cur) {
            const row = dist[i];
            if (row) row[j] = via;
            updates++;
            t.line(7)
              .say(`Yes: dist[${labels[i]}][${labels[j]}] becomes ${via}.`)
              .panels(m({ type: 'setCell', row: i, col: j, value: via }));
          }
        }
      }
      t.panels(g({ type: 'highlightNode', ids: [], style: 'compare' }));
    }
    t.panels(
      m({ type: 'highlightCell', cells: [], style: 'visited' }),
      m({ type: 'pointer', name: 'k', cell: null }),
      g({ type: 'highlightNode', ids: [], style: 'active' }),
    );
    t.line(12)
      .say(
        `Done after ${n} rounds and ${updates} update${updates === 1 ? '' : 's'}. Every cell is a shortest-path length.`,
      )
      .auxiliary('updates', 'map', { rounds: n, updates });
    return t.finish();
  },
});
