import { defineAlgorithm } from '@/engine/registry';
import { buildResidual, flowTable, flowValue, pathArcs } from './flow';
import { routeTo, spareSearch } from './edmondsKarp';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function minCut(g: Residual, s: Node, t: Node): Arc[] {
  maxFlow(g, s, t);                                  // saturate the network first
  const side = new Set<Node>([s]), queue = [s];
  while (queue.length > 0) {                         // everything s can still reach
    const u = queue.shift();
    for (const v of g.neighbours(u))
      if (!side.has(v) && g.left(u, v) > 0) { side.add(v); queue.push(v); }
  }
  return g.arcs.filter((a) =>                        // the arcs that cross the line
    side.has(a.from) && !side.has(a.to) && a.capacity > 0);
}
`;

const OPTS = {
  kinds: ['flow'] as const,
  size: { min: 4, max: 9, default: 7 },
};

export const minCut = defineAlgorithm({
  id: 'min-cut',
  name: 'Minimum cut',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(V·E²)', worst: 'O(V·E²)' }, space: 'O(V + E)' },
  tags: ['min-cut', 'max-flow', 'duality', 'residual', 'network'],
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

    t.line(2)
      .say(
        `A cut splits the nodes into the side holding ${name(s)} and the side holding ` +
          `${name(sink)}; its capacity is the total on the arcs crossing from the first to the ` +
          'second. The smallest such cut always equals the largest flow, and the flow is how you ' +
          'find it.',
      )
      .highlightNode([s, sink], 'active');

    // The augmenting rounds, one step each: this page is about what is left afterwards.
    for (let round = 0; round < LIMIT; round++) {
      const { seen, prev } = spareSearch(r, s);
      if (!seen.has(sink)) break;
      const path = routeTo(prev, s, sink);
      const arcs = pathArcs(path);
      // Source and sink are the same node, so the route has no arc on it: `spare` would keep
      // its initial Infinity and be added to the published total. See fordFulkerson.
      if (arcs.length === 0) break;
      const ids: string[] = [];
      let spare = Infinity;
      for (const [u, v] of arcs) {
        const id = r.arc(u, v);
        if (id === null) continue;
        ids.push(id);
        spare = Math.min(spare, r.left(id));
      }
      for (const [u, v] of arcs) r.push(u, v, spare);
      total += spare;
      // The first of the page's two phases, named where it starts: a break above leaves the loop
      // altogether, so this is reached once, on the first round that actually sends anything.
      if (round === 0) t.line(2).phase('augment');
      t.line(2)
        .say(
          `Send ${String(spare)} along ${path.map((id) => name(id)).join(' → ')}. ` +
            `The flow is now ${String(total)}.`,
        )
        .highlightEdge(ids, 'path');
      t.auxiliary('flow', 'map', { ...flowTable(r), total });
    }

    // The second phase: the augmenting rounds are above, and this is the walk that reads the cut
    // off the residual.
    t.line(2)
      .say(
        `The flow is maximum at ${String(total)}. Now ask which nodes ${name(s)} can still reach ` +
          'along arcs with capacity to spare.',
      )
      .highlightEdge([], 'path');
    t.line(2).phase('reachable');

    const side = new Set([s]);
    t.line(3)
      .say(`${name(s)} is on its own side to begin with.`)
      .highlightNode([s], 'active');
    const queue = [s];
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      t.line(5).pointer('at', u);
      for (const { to: v, edgeId } of t.neighbors(u)) {
        if (side.has(v)) continue;
        if (r.left(edgeId) === 0) {
          if ((r.capacity.get(edgeId) ?? 0) > 0)
            t.line(7)
              .say(`${name(u)} → ${name(v)} is full, so ${name(v)} cannot be reached that way.`)
              .highlightEdge([edgeId], 'muted');
          continue;
        }
        side.add(v);
        queue.push(v);
        t.line(7)
          .say(
            `${name(u)} → ${name(v)} still has ${String(r.left(edgeId))} spare, so ${name(v)} ` +
              `joins ${name(s)}'s side.`,
          )
          .highlightNode([...side], 'active');
      }
    }

    const other = t.ids().filter((id) => !side.has(id));
    t.pointer('at', null);
    t.line(9)
      .say(
        `${name(s)} can reach ${[...side].map((id) => name(id)).join(', ')} and no further. ` +
          `That is the cut: ${other.map((id) => name(id)).join(', ')} are on ${name(sink)}'s side.`,
      )
      .highlightNode(other, 'muted');
    t.highlightNode([...side], 'active');

    const crossing: string[] = [];
    let capacity = 0;
    for (const [id, cap] of r.capacity) {
      const ends = r.ends(id);
      if (ends === null || cap === 0) continue;
      if (side.has(ends.from) && !side.has(ends.to)) {
        crossing.push(id);
        capacity += cap;
      }
    }
    t.line(9)
      .say(
        `The arcs crossing the line are ${crossing
          .map((id) => {
            const ends = r.ends(id);
            return ends === null ? '' : `${name(ends.from)}→${name(ends.to)}`;
          })
          .join(', ')}, and every one of them is full — which is why nothing gets past.`,
      )
      .highlightEdge(crossing, 'error');
    t.auxiliary(
      'cut',
      'array',
      crossing.map((id) => {
        const ends = r.ends(id);
        return ends === null ? '' : `${name(ends.from)}→${name(ends.to)}`;
      }),
    );

    // Not a note: this is the closing sentence, at the step the right end of the axis already
    // marks — the mirror of an opening label at step 1. The two ticks name the two phases.
    t.line(10)
      .say(
        `Their capacities add to ${String(capacity)}, the same as the maximum flow of ` +
          `${String(flowValue(r))}. No cut can be smaller, because every unit of flow has to ` +
          'cross it, and no flow can be larger, because the cut is the bottleneck.',
      )
      .auxiliary('flow', 'map', { ...flowTable(r), total, cut: capacity });
    return t.finish();
  },
});
