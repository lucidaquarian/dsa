import { defineAlgorithm } from '@/engine/registry';
import { createGraphSnapshot } from '@/engine/reducers/graph';
import { createGridSnapshot } from '@/engine/reducers/grid';
import { CompositeTracer } from '@/engine/tracer';
import type { CellRef, CellValue, EventMap, PanelEvent } from '@/engine/trace';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function heldKarp(cost: number[][], n: number): number {
  const best = new Map<string, number>();          // "subset,last" -> cheapest way there
  for (let j = 1; j < n; j++) best.set(\`\${1 << j},\${j}\`, cost[0][j]);
  for (let size = 2; size < n; size++) {
    for (const set of subsetsOfSize(size, n)) {     // every set of that many cities, minus 0
      for (const last of members(set)) {
        const before = set ^ (1 << last);           // the set without its last city
        let cheapest = Infinity;
        for (const via of members(before))          // whoever we came from
          cheapest = Math.min(cheapest, best.get(\`\${before},\${via}\`) + cost[via][last]);
        best.set(\`\${set},\${last}\`, cheapest);
      }
    }
  }
  const all = (1 << n) - 2;                         // every city except the start
  let tour = Infinity;
  for (let last = 1; last < n; last++)
    tour = Math.min(tour, best.get(\`\${all},\${last}\`) + cost[last][0]);
  return tour;
}
`;

const OPTS = {
  kinds: ['complete'] as const,
  size: { min: 4, max: 8, default: 6 },
};

const GRAPH = 'graph';
const TABLE = 'table';
const INF = Infinity;

/** An unreachable cell reads as ∞ rather than the word. */
const show = (v: number): CellValue => (v === INF ? '∞' : v);

function membersOf(mask: number, labels: string[]): string[] {
  const names: string[] = [];
  for (let i = 0; i < labels.length; i++) if ((mask >> i) & 1) names.push(labels[i] ?? String(i));
  return names;
}

/** `{A, C, D}` — for prose, where there is room for it. */
function setName(mask: number, labels: string[]): string {
  return `{${membersOf(mask, labels).join(', ')}}`;
}

/** `ACD` — for the table's row headings, which have one column's width to live in. */
function setLabel(mask: number, labels: string[]): string {
  return membersOf(mask, labels).join('') || '–';
}

function members(mask: number): number[] {
  const out: number[] = [];
  for (let i = 0; mask >> i; i++) if ((mask >> i) & 1) out.push(i);
  return out;
}

export const heldKarp = defineAlgorithm({
  id: 'held-karp',
  name: 'Travelling salesman (Held-Karp)',
  category: 'graph',
  structure: 'composite',
  complexity: {
    time: { best: 'O(2ⁿ·n²)', average: 'O(2ⁿ·n²)', worst: 'O(2ⁿ·n²)' },
    space: 'O(2ⁿ·n)',
  },
  tags: ['tsp', 'bitmask', 'dynamic-programming', 'np-hard', 'subsets'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    size: OPTS.size,
    weighted: true,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size, weighted: true }),
  run(input: GraphInput) {
    const spec = { ...input.graph, directed: false, weighted: true };
    const snapshot = createGraphSnapshot(spec);
    const ids = Object.keys(snapshot.nodes);
    const n = ids.length;
    const labels = ids.map((id) => snapshot.nodes[id]?.label ?? id);

    // full cost matrix; a missing edge is a road that does not exist
    const cost: number[][] = ids.map(() => ids.map(() => INF));
    for (const edge of Object.values(snapshot.edges)) {
      const a = ids.indexOf(edge.from);
      const b = ids.indexOf(edge.to);
      const w = edge.weight ?? 1;
      if (a < 0 || b < 0) continue;
      (cost[a] ?? [])[b] = w;
      (cost[b] ?? [])[a] = w;
    }

    // rows are subsets of the cities after the start, columns are the city arrived at
    const subsets = Array.from({ length: 1 << (n - 1) }, (_, i) => i << 1);
    const rowLabels = subsets.map((mask) => setLabel(mask, labels));
    const colLabels = labels.slice(1);
    const grid = createGridSnapshot(subsets.length, Math.max(1, n - 1), {
      rowLabels,
      colLabels,
    });
    const t = CompositeTracer.of(
      [
        { name: GRAPH, kind: 'graph', title: 'Cities', state: snapshot },
        {
          name: TABLE,
          kind: 'grid',
          title: 'cheapest way to reach each city, by set visited',
          state: grid,
        },
      ],
      { weights: [2, 3] },
    );
    const g = (event: EventMap['graph']): PanelEvent => ({ name: GRAPH, kind: 'graph', event });
    const m = (event: EventMap['grid']): PanelEvent => ({ name: TABLE, kind: 'grid', event });
    const row = (mask: number) => subsets.indexOf(mask);

    if (n < 3) {
      t.line(1).say('A tour needs at least three cities.').note('too small');
      t.auxiliary('result', 'map', { tour: 0 });
      return t.finish();
    }

    /** best[mask][last]: the cheapest way from the start through `mask`, ending at `last`. */
    const best = new Map<string, number>();
    const from = new Map<string, number>();
    const key = (mask: number, last: number) => `${String(mask)},${String(last)}`;

    t.line(2)
      .say(
        `Every tour visits all ${String(n)} cities and returns, so fix ${labels[0]} as the start. ` +
          'The table holds, for each set of cities visited and each city arrived at last, the ' +
          'cheapest way to have got there — which is all a later step needs to know.',
      )
      .panels(g({ type: 'highlightNode', ids: [ids[0] ?? ''], style: 'active' }));

    for (let j = 1; j < n; j++) {
      const mask = 1 << j;
      const direct = (cost[0] ?? [])[j] ?? INF;
      best.set(key(mask, j), direct);
      t.line(3)
        .say(`Straight from ${labels[0]} to ${labels[j]} costs ${String(direct)}.`)
        .panels(
          m({ type: 'setCell', row: row(mask), col: j - 1, value: show(direct) }),
          m({ type: 'highlightCell', cells: [[row(mask), j - 1]], style: 'found' }),
        );
    }

    for (let size = 2; size < n; size++) {
      t.line(4)
        .say(
          `Now the sets of ${String(size)} cities. Each is built from a set of ${String(size - 1)} ` +
            'that is already worked out, which is why the sizes go in order.',
        )
        .phase(`size ${String(size)}`);
      for (const mask of subsets) {
        if (members(mask).length !== size) continue;
        for (const last of members(mask)) {
          const before = mask ^ (1 << last);
          let cheapest = INF;
          let via = -1;
          for (const mid of members(before)) {
            const so = best.get(key(before, mid)) ?? INF;
            const step = (cost[mid] ?? [])[last] ?? INF;
            if (so + step < cheapest) {
              cheapest = so + step;
              via = mid;
            }
          }
          best.set(key(mask, last), cheapest);
          if (via >= 0) from.set(key(mask, last), via);
          t.line(11)
            .say(
              cheapest === INF
                ? `${setName(mask, labels)} ending at ${labels[last]} cannot be reached.`
                : `${setName(mask, labels)} ending at ${labels[last]}: cheapest is ` +
                    `${String(cheapest)}, arriving from ${labels[via] ?? '?'}.`,
            )
            .panels(
              m({ type: 'setCell', row: row(mask), col: last - 1, value: show(cheapest) }),
              m({
                type: 'highlightCell',
                cells: [
                  [row(mask), last - 1],
                  ...(via >= 0 ? ([[row(before), via - 1]] as CellRef[]) : []),
                ],
                style: 'compare',
              }),
            );
        }
      }
    }

    const all = (1 << n) - 2;
    let tour = INF;
    let end = -1;
    for (let last = 1; last < n; last++) {
      const back = (cost[last] ?? [])[0] ?? INF;
      const total = (best.get(key(all, last)) ?? INF) + back;
      if (total < tour) {
        tour = total;
        end = last;
      }
    }

    if (end < 0 || tour === INF) {
      t.line(19)
        .say('No tour visits every city: the roads do not allow it.')
        .panels(m({ type: 'highlightCell', cells: [], style: 'compare' }));
      t.auxiliary('result', 'map', { tour: 'none' });
      return t.finish();
    }

    // read the tour back through the `from` trail
    const order: number[] = [];
    let mask = all;
    let at = end;
    while (at >= 0) {
      order.push(at);
      const prev = from.get(key(mask, at));
      mask ^= 1 << at;
      at = prev ?? -1;
    }
    order.push(0);
    order.reverse();

    const edges: string[] = [];
    for (let i = 0; i < order.length; i++) {
      const a = ids[order[i] ?? 0] ?? '';
      const b = ids[order[(i + 1) % order.length] ?? 0] ?? '';
      const found = Object.values(snapshot.edges).find(
        (e) => (e.from === a && e.to === b) || (e.from === b && e.to === a),
      );
      if (found) edges.push(found.id);
    }

    const names = order.map((i) => labels[i] ?? String(i));
    t.line(19)
      .say(
        `The cheapest tour costs ${String(tour)}: ${names.join(' → ')} → ${labels[0]}. Every one ` +
          `of the ${String(subsets.length - 1)} subsets was solved once, which is what turns ` +
          'a factorial search into an exponential one.',
      )
      .panels(
        g({ type: 'highlightNode', ids: [...ids], style: 'found' }),
        g({ type: 'highlightEdge', ids: edges, style: 'path' }),
        m({ type: 'highlightCell', cells: [[row(all), end - 1]], style: 'found' }),
      );
    t.auxiliary('result', 'map', { tour, order: names.join(' ') });
    return t.finish();
  },
});
