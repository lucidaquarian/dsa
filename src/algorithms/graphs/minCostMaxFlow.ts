import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { buildResidual, flowValue } from './flow';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function minCostMaxFlow(g: Residual, s: Node, t: Node) {
  let flow = 0, cost = 0;
  for (;;) {
    const dist = new Map([[s, 0]]), from = new Map<Node, Arc>();
    const queue = [s], inQueue = new Set([s]);
    while (queue.length > 0) {                      // SPFA: reverse arcs cost less than nothing
      const u = queue.shift();
      inQueue.delete(u);
      for (const [a, v] of g.arcsFrom(u)) {
        if (g.left(a) === 0) continue;
        const d = dist.get(u) + g.cost(a);
        if (d < (dist.get(v) ?? Infinity)) {
          dist.set(v, d); from.set(v, a);
          if (!inQueue.has(v)) { queue.push(v); inQueue.add(v); }
        }
      }
    }
    if (!dist.has(t)) return { flow, cost };        // t out of reach: the flow is maximum
    let spare = Infinity;
    for (const a of route(from, t)) spare = Math.min(spare, g.left(a));
    for (const a of route(from, t)) g.push(a, spare);
    flow += spare;
    cost += spare * dist.get(t);
  }
}
`;

/**
 * A cost per unit for every arc. A spec carries one number per edge and that is already spoken
 * for as the capacity, so the second number a min-cost problem needs is derived from the arc's
 * position: deterministic, in 1..9, and the same on every run of the same network.
 *
 * Exported because a test that checks the cost is minimal has to know what the costs are. They
 * are part of the instance, like the capacities, not part of the answer.
 */
export function costsOf(spec: GraphSpec): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of spec.edges) {
    if (e.from === e.to) continue;
    const key = `${e.from}>${e.to}`;
    if (out.has(key)) continue;
    out.set(key, 1 + ((out.size * 5 + 3) % 9));
  }
  return out;
}

const OPTS = { kinds: ['flow'] as const, size: { min: 4, max: 9, default: 7 } };

export const minCostMaxFlow = defineAlgorithm({
  id: 'min-cost-max-flow',
  name: 'Min-cost max flow (SPFA)',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V·E)', average: 'O(F·V·E)', worst: 'O(F·V·E)' },
    space: 'O(V + E)',
  },
  tags: ['max-flow', 'min-cost', 'residual', 'spfa', 'negative-costs', 'network'],
  source: { ts: source },
  inputSchema: graphSchema({
    kinds: [...OPTS.kinds],
    size: OPTS.size,
    directed: true,
    weighted: true,
    // Unlike the four max-flow pages, this one prices what it sends, and the shared residual
    // network cannot tell an undo from a real arc running the same way. The layered generator
    // never produces such a pair; the editor and a link can.
    antiparallel: false,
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
    const name = (id: string): string => t.label(id);
    /** Cost per unit on each arc; a partner arc is priced at the negative of what it undoes. */
    const cost = new Map<string, number>();
    for (const [key, price] of costsOf(input.graph)) {
      const [from = '', to = ''] = key.split('>');
      const id = r.arc(from, to);
      if (id !== null) cost.set(id, price);
    }

    const costNow = (): number => {
      let total = 0;
      for (const [id, cap] of r.capacity) {
        if (cap === 0) continue;
        total += (cap - r.left(id)) * (cost.get(id) ?? 0);
      }
      return total;
    };
    const show = (): void => {
      const table: Record<string, string | number> = {};
      for (const [id, cap] of r.capacity) {
        if (cap === 0) continue;
        const e = r.ends(id);
        if (e === null) continue;
        table[`${name(e.from)}→${name(e.to)}`] = `${cap - r.left(id)}/${cap} @${cost.get(id) ?? 0}`;
      }
      table.total = flowValue(r);
      table.cost = costNow();
      t.auxiliary('flow', 'map', table);
    };

    /** Augmentations are capped so a pathological network cannot produce an unusable trace. */
    const LIMIT = 30;
    let paths = 0;

    t.line(2)
      .say(
        `Each arc now carries two numbers: the room it has left, and what a unit costs to send ` +
          `along it, written after the @. Take the cheapest route from ${name(s)} to ` +
          `${name(sink)} every time and the flow ends up maximum and, at every size it passes ` +
          `through, as cheap as a flow of that size can be.`,
      )
      .highlightNode([s, sink], 'active');
    show();

    for (;;) {
      if (paths >= LIMIT) break;
      // ---- SPFA -----------------------------------------------------------
      const dist = new Map<string, number>([[s, 0]]);
      const from = new Map<string, { from: string; edgeId: string }>();
      const queue: string[] = [s];
      const inQueue = new Set<string>([s]);
      t.line(4)
        .say(
          `Search for the cheapest route, not the shortest one. A partner arc undoes flow, so it ` +
            `is priced at minus what it undoes — negative weights, which is why this is SPFA and ` +
            `not Dijkstra.`,
        )
        .setNodeMeta(s, 'c', 0);
      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) break;
        inQueue.delete(u);
        for (const { to: v, edgeId } of t.neighbors(u)) {
          if (r.left(edgeId) === 0) continue;
          const d = (dist.get(u) ?? 0) + (cost.get(edgeId) ?? 0);
          if (d >= (dist.get(v) ?? Number.POSITIVE_INFINITY)) continue;
          dist.set(v, d);
          from.set(v, { from: u, edgeId });
          t.line(13)
            .say(
              `${name(v)} is cheaper through ${name(u)}: ${String(d)} per unit ` +
                `(${String(dist.get(u) ?? 0)} to get to ${name(u)}, then ` +
                `${String(cost.get(edgeId) ?? 0)} more).`,
            )
            .setNodeMeta(v, 'c', d);
          if (inQueue.has(v)) continue;
          queue.push(v);
          inQueue.add(v);
        }
      }

      if (!dist.has(sink)) {
        t.line(18)
          .say(
            `No route to ${name(sink)} has any room left, so the flow is maximum and no cheaper ` +
              `one of the same size exists.`,
          )
          .note('done');
        break;
      }

      // ---- the cheapest route ---------------------------------------------
      const arcs: string[] = [];
      const route: string[] = [sink];
      let spare = Number.POSITIVE_INFINITY;
      for (let v = sink; v !== s;) {
        const step = from.get(v);
        if (step === undefined) break;
        spare = Math.min(spare, r.left(step.edgeId));
        arcs.push(step.edgeId);
        route.push(step.from);
        v = step.from;
      }
      arcs.reverse();
      route.reverse();
      t.line(20)
        .say(
          `The cheapest route is ${route.map(name).join(' → ')}, at ` +
            `${String(dist.get(sink) ?? 0)} per unit. The tightest arc on it has ` +
            `${plural(spare, 'unit')} of room, so that is what goes.`,
        )
        .highlightNode(route, 'found');
      t.highlightEdge(arcs, 'found');

      t.line(21)
        .say(`Push it: every arc on the route loses that much room, and its partner gains it.`)
        .note('push');
      for (const edgeId of arcs) {
        const e = r.ends(edgeId);
        if (e === null) continue;
        r.push(e.from, e.to, spare);
        const partner = r.arc(e.to, e.from);
        if (partner !== null && !cost.has(partner)) cost.set(partner, -(cost.get(edgeId) ?? 0));
      }
      paths += 1;
      t.line(23)
        .say(
          `That route added ${String(spare)} × ${String(dist.get(sink) ?? 0)} = ` +
            `${String(spare * (dist.get(sink) ?? 0))} to the bill. Flow ${String(flowValue(r))} ` +
            `at a cost of ${String(costNow())}, over ${plural(paths, 'path')} so far.`,
        )
        .highlightEdge([], 'found');
      show();
    }

    t.highlightNode([], 'found');
    t.highlightEdge([], 'found');
    for (const id of t.ids()) t.setNodeMeta(id, 'c', null);
    t.line(18)
      .say(
        `Maximum flow ${String(flowValue(r))} at a cost of ${String(costNow())}, over ` +
          `${plural(paths, 'augmenting path')}. No cheaper maximum flow exists: taking the ` +
          `cheapest route each time leaves no negative-cost loop in the residual network, and a ` +
          `flow can only be made cheaper by pushing a unit round such a loop.`,
      )
      .highlightNode([s, sink], 'active');
    show();
    return t.finish();
  },
});
