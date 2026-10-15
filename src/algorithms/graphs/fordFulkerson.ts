import { defineAlgorithm } from '@/engine/registry';
import { buildResidual, flowTable, flowValue, pathArcs, type Residual } from './flow';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function fordFulkerson(g: Residual, s: Node, t: Node): number {
  let total = 0;
  for (;;) {
    const path = dfs(g, s, t, new Set());          // any route with capacity to spare
    if (path === null) return total;               // none left, so the flow is maximum
    let spare = Infinity;
    for (const [u, v] of arcs(path)) spare = Math.min(spare, g.left(u, v));
    for (const [u, v] of arcs(path)) g.push(u, v, spare);   // use it, and allow undoing
    total += spare;
  }
}

function dfs(g: Residual, u: Node, t: Node, seen: Set<Node>): Node[] | null {
  if (u === t) return [t];
  seen.add(u);
  for (const v of g.neighbours(u)) {
    if (seen.has(v) || g.left(u, v) === 0) continue;        // nothing spare that way
    const rest = dfs(g, v, t, seen);
    if (rest !== null) return [u, ...rest];
  }
  return null;
}
`;

const OPTS = {
  kinds: ['flow'] as const,
  size: { min: 4, max: 9, default: 7 },
};

/** Arcs of a path, as tracer edge ids, for highlighting. */
function arcIds(r: Residual, path: string[]): string[] {
  const out: string[] = [];
  for (const [u, v] of pathArcs(path)) {
    const id = r.arc(u, v);
    if (id !== null) out.push(id);
  }
  return out;
}

export const fordFulkerson = defineAlgorithm({
  id: 'ford-fulkerson',
  name: 'Max flow: Ford-Fulkerson',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(E·f)', worst: 'O(E·f)' }, space: 'O(V + E)' },
  tags: ['max-flow', 'residual', 'augmenting-path', 'dfs', 'network'],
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
        'path',
        'array',
        path.map((id) => name(id)),
      );
    };

    t.line(2)
      .say(
        `Flow leaves ${name(s)} and must reach ${name(sink)}. No arc may carry more than its ` +
          'capacity and every other node passes on exactly what it takes in. The number on each ' +
          'arc is what it still has spare.',
      )
      .highlightNode([s, sink], 'active');
    show([]);

    /** Depth-first search for any route with spare capacity, narrating as it goes. */
    const dfs = (u: string, seen: Set<string>): string[] | null => {
      if (u === sink) {
        t.line(14)
          .say(`${name(u)} is the sink: that is a route.`)
          .pointer('at', u);
        return [u];
      }
      seen.add(u);
      t.line(15).pointer('at', u);
      for (const { to: v, edgeId } of t.neighbors(u)) {
        if (seen.has(v)) continue;
        if (r.left(edgeId) === 0) {
          // a partner arc that has never carried flow is not part of the picture yet
          if ((r.capacity.get(edgeId) ?? 0) > 0)
            t.line(17)
              .say(`${name(u)} → ${name(v)} is full, so it is no use here.`)
              .highlightEdge([edgeId], 'muted');
          continue;
        }
        t.line(18)
          .say(`Try ${name(u)} → ${name(v)}, which has ${String(r.left(edgeId))} spare.`)
          .highlightEdge([edgeId], 'compare');
        const rest = dfs(v, seen);
        if (rest !== null) return [u, ...rest];
        t.line(18)
          .say(`Nothing reaches ${name(sink)} through ${name(v)}: back to ${name(u)}.`)
          .pointer('at', u);
      }
      t.line(21)
        .say(`${name(u)} leads nowhere with capacity to spare.`)
        .pointer('at', u);
      return null;
    };

    for (;;) {
      if (rounds++ >= LIMIT) break;
      t.line(4)
        .say(`Look for a route from ${name(s)} to ${name(sink)} with capacity to spare.`)
        .highlightEdge([], 'path');
      const path = dfs(s, new Set());
      if (path === null) {
        t.line(5)
          .say(
            `No route from ${name(s)} has any capacity left, so nothing more can be sent: the ` +
              `flow of ${String(total)} is maximum.`,
          )
          .pointer('at', null);
        break;
      }

      const ids = arcIds(r, path);
      const arcs = pathArcs(path);
      if (arcs.length === 0) {
        // The route is the source on its own, which happens only when it is also the sink.
        // There is then no arc to measure, so `spare` kept its initial Infinity and
        // `total += spare` published a flow of Infinity in the panel beside a closing line
        // that correctly said 0. Such a network is below this page's declared minimum and is
        // refused at both doors now, but an empty route is still not something to send along.
        t.line(5)
          .say(
            `${name(s)} is both the source and the sink, so there is no route to send anything ` +
              `along: the flow is ${String(total)}.`,
          )
          .pointer('at', null);
        break;
      }
      let spare = Infinity;
      for (const [u, v] of arcs) {
        const id = r.arc(u, v);
        if (id !== null) spare = Math.min(spare, r.left(id));
      }
      t.line(7)
        .say(
          `The route ${path.map((id) => name(id)).join(' → ')} is limited by its tightest arc, ` +
            `so it can take ${String(spare)}.`,
        )
        .highlightEdge(ids, 'path');
      show(path);

      for (const [u, v] of arcs) r.push(u, v, spare);
      t.line(8)
        .say(
          `Send ${String(spare)} along it. Each arc loses that much spare capacity, and its ` +
            'partner going the other way gains it, which is what lets a later route undo this one.',
        )
        .highlightEdge(ids, 'found');
      total += spare;
      // One phase per augmenting round: the label is the flow the round leaves behind.
      t.line(9)
        .say(`The flow is now ${String(total)}.`)
        .phase(`flow ${String(total)}`);
      show(path);
    }

    t.pointer('at', null);
    const value = flowValue(r);
    // the last search's colours would otherwise outlive it and read as part of the answer
    for (const style of ['muted', 'compare', 'path', 'found'] as const) t.highlightEdge([], style);
    t.line(5)
      .say(`Maximum flow from ${name(s)} to ${name(sink)}: ${String(value)}.`)
      .highlightNode([s, sink], 'found');
    show([]);
    return t.finish();
  },
});
