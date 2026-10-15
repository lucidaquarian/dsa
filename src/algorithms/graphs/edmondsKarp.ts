import { defineAlgorithm } from '@/engine/registry';
import { buildResidual, flowTable, flowValue, pathArcs, type Residual } from './flow';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function edmondsKarp(g: Residual, s: Node, t: Node): number {
  let total = 0;
  for (;;) {
    const prev = new Map<Node, Node>(), queue = [s], seen = new Set([s]);
    while (queue.length > 0) {                       // breadth first: fewest arcs wins
      const u = queue.shift();
      for (const v of g.neighbours(u)) {
        if (seen.has(v) || g.left(u, v) === 0) continue;
        seen.add(v); prev.set(v, u); queue.push(v);
      }
    }
    if (!seen.has(t)) return total;                  // t is out of reach, so that is all
    let spare = Infinity;
    for (const [u, v] of routeTo(prev, s, t)) spare = Math.min(spare, g.left(u, v));
    for (const [u, v] of routeTo(prev, s, t)) g.push(u, v, spare);
    total += spare;
  }
}
`;

const OPTS = {
  kinds: ['flow'] as const,
  size: { min: 4, max: 9, default: 7 },
};

/** The route the search recorded, read back from the sink. */
export function routeTo(prev: Map<string, string>, s: string, t: string): string[] {
  const path = [t];
  let at = t;
  while (at !== s) {
    const up = prev.get(at);
    if (up === undefined) return [];
    path.unshift(up);
    at = up;
  }
  return path;
}

/**
 * Breadth-first search over arcs with capacity to spare. Shared with the min-cut page,
 * which needs the same search twice: once to find routes and once to see what is left.
 */
export function spareSearch(
  r: Residual,
  from: string,
  visit?: (u: string, v: string, edgeId: string) => void,
): { seen: Set<string>; prev: Map<string, string> } {
  const seen = new Set([from]);
  const prev = new Map<string, string>();
  const queue = [from];
  while (queue.length > 0) {
    const u = queue.shift();
    if (u === undefined) break;
    for (const { to: v, edgeId } of r.tracer.neighbors(u)) {
      if (seen.has(v) || r.left(edgeId) === 0) continue;
      seen.add(v);
      prev.set(v, u);
      queue.push(v);
      visit?.(u, v, edgeId);
    }
  }
  return { seen, prev };
}

export const edmondsKarp = defineAlgorithm({
  id: 'edmonds-karp',
  name: 'Max flow: Edmonds-Karp',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(V·E²)', worst: 'O(V·E²)' }, space: 'O(V + E)' },
  tags: ['max-flow', 'residual', 'augmenting-path', 'bfs', 'network'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    size: OPTS.size,
    directed: true,
    weighted: true,
  }),
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      size: OPTS.size,
      directed: true,
      weighted: true,
    }),
  run(input: GraphInput) {
    const r = buildResidual(input.graph);
    const t = r.tracer;
    const s = r.source;
    const sink = r.sink;
    const name = (id: string) => t.label(id);
    /** Rounds are capped so a pathological capacity cannot produce an unusable trace. */
    const LIMIT = 40;
    let total = 0;
    let rounds = 0;

    const show = (path: string[]) => {
      t.auxiliary('flow', 'map', { ...flowTable(r), total });
      t.auxiliary(
        'route',
        'array',
        path.map((id) => name(id)),
      );
    };

    t.line(2)
      .say(
        `Ford-Fulkerson takes any route it finds. Edmonds-Karp takes the one with the fewest ` +
          `arcs, by searching breadth first, and that single change is what bounds the number of ` +
          `rounds no matter how large the capacities are.`,
      )
      .highlightNode([s, sink], 'active');
    show([]);

    // The rounds are the phases: one search plus one augmentation each, and the last of them is
    // the search that finds no route, which is what makes the flow maximum.
    //
    // Only the first seven are labelled. The round count is augmentations plus one and `LIMIT`
    // is far above the eight ticks the axis will show, so a dense draw at the top of the schema
    // reaches nine and the axis drops every tick rather than showing the first eight.
    const ROUNDS_LABELLED = 7;
    for (;;) {
      if (rounds++ >= LIMIT) break;
      t.line(4)
        .say(`Search out from ${name(s)}, one arc further each time, over what has spare capacity.`)
        .highlightEdge([], 'path');
      if (rounds <= ROUNDS_LABELLED) {
        t.line(4)
          .say(
            `Round ${String(rounds)}: one breadth-first search, then an augmentation along ` +
              `what it found if it reached ${name(sink)} at all. The flow stands at ` +
              `${String(total)} going in.`,
          )
          .phase(`round ${String(rounds)}`);
      }
      t.highlightNode([s], 'active');
      const reached: string[] = [s];
      const { seen, prev } = spareSearch(r, s, (u, v, edgeId) => {
        reached.push(v);
        t.line(9)
          .say(`${name(v)} is reachable through ${name(u)}, with ${String(r.left(edgeId))} spare.`)
          .highlightNode([...reached], 'visited');
        t.highlightEdge([edgeId], 'compare');
      });

      if (!seen.has(sink)) {
        t.line(12)
          .say(
            `The search stopped without reaching ${name(sink)}: no route has any capacity left, ` +
              `so the flow of ${String(total)} is maximum.`,
          )
          .pointer('at', null);
        break;
      }

      const path = routeTo(prev, s, sink);
      const arcs = pathArcs(path);
      if (arcs.length === 0) {
        // Source and sink are the same node, so there is no arc on the route: `spare` would
        // keep its initial Infinity and be added to the published total. See fordFulkerson.
        t.line(12)
          .say(
            `${name(s)} is both the source and the sink, so there is no route to send anything ` +
              `along: the flow is ${String(total)}.`,
          )
          .pointer('at', null);
        break;
      }
      const ids: string[] = [];
      let spare = Infinity;
      for (const [u, v] of arcs) {
        const id = r.arc(u, v);
        if (id === null) continue;
        ids.push(id);
        spare = Math.min(spare, r.left(id));
      }
      t.line(14)
        .say(
          `The shortest route is ${path.map((id) => name(id)).join(' → ')}, ` +
            `${String(arcs.length)} arcs long, and its tightest one allows ${String(spare)}.`,
        )
        .highlightEdge(ids, 'path');
      show(path);

      for (const [u, v] of arcs) r.push(u, v, spare);
      t.line(15)
        .say(
          `Send ${String(spare)}. Every arc on the route loses that much spare capacity and its ` +
            'partner gains it, so a later round can still send flow back the other way.',
        )
        .highlightEdge(ids, 'found');
      total += spare;
      t.line(16).say(`The flow is now ${String(total)}.`);
      show(path);
    }

    t.pointer('at', null);
    const value = flowValue(r);
    // the last search's colours would otherwise outlive it and read as part of the answer
    for (const style of ['compare', 'path', 'found'] as const) t.highlightEdge([], style);
    t.highlightNode([], 'visited');
    t.highlightNode([], 'active');
    t.line(12)
      .say(`Maximum flow from ${name(s)} to ${name(sink)}: ${String(value)}.`)
      .highlightNode([s, sink], 'found');
    show([]);
    return t.finish();
  },
});
