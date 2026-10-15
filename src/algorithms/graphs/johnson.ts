import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function johnson(g: Graph): Map<Node, Map<Node, number>> | null {
  const h = new Map<Node, number>();               // potential from a virtual source
  for (const v of g.nodes) h.set(v, 0);            // q reaches every node at cost 0
  for (let round = 1; round <= g.nodes.length; round++)
    for (const [u, v, w] of g.edges)
      if (h.get(u) + w < h.get(v)) h.set(v, h.get(u) + w);
  for (const [u, v, w] of g.edges)
    if (h.get(u) + w < h.get(v)) return null;      // a negative cycle: no potential exists
  const reweighted = g.edges.map(
    ([u, v, w]) => [u, v, w + h.get(u) - h.get(v)]);
  const all = new Map<Node, Map<Node, number>>();
  for (const s of g.nodes) {
    const d = dijkstra(reweighted, s);             // every weight is now >= 0
    for (const [v, dv] of d) d.set(v, dv - h.get(s) + h.get(v));
    all.set(s, d);
  }
  return all;
}
`;

const OPTS = {
  kinds: ['dag', 'connected'] as const,
  directed: true,
  weighted: true,
  weightRange: [-3, 9] as [number, number],
  size: { min: 4, max: 7, default: 5 },
};

const schema = graphSchema({
  kinds: [...OPTS.kinds],
  size: OPTS.size,
  directed: true,
  weighted: true,
  weightRange: OPTS.weightRange,
});

/** Every arc as (from, to, weight), which is what both halves of the algorithm work over. */
function arcsOf(t: GraphTracer): { from: string; to: string; edgeId: string }[] {
  const out: { from: string; to: string; edgeId: string }[] = [];
  for (const from of t.ids())
    for (const { to, edgeId } of t.neighbors(from)) out.push({ from, to, edgeId });
  return out;
}

export const johnson = defineAlgorithm({
  id: 'johnson',
  name: "Johnson's algorithm",
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V·E)', average: 'O(V·E·log V)', worst: 'O(V·E·log V)' },
    space: 'O(V²)',
  },
  tags: ['all-pairs', 'shortest-path', 'reweighting', 'negative-weights', 'potential'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed) =>
    generateGraphInput(seed, {
      kinds: [...OPTS.kinds],
      size: OPTS.size,
      directed: true,
      weighted: true,
      weightRange: OPTS.weightRange,
    }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: true, weighted: true });
    const real = t.ids();
    const name = (id: string) => t.label(id);
    if (real.length === 0) return t.finish();

    const arcs = arcsOf(t);
    const weight = new Map(arcs.map((arc) => [arc.edgeId, t.weight(arc.edgeId)]));
    const h = new Map<string, number>(real.map((id) => [id, 0]));

    const rows: string[] = [];
    const showPotential = () => {
      const state: Record<string, number | string> = {};
      for (const id of real) state[name(id)] = h.get(id) ?? 0;
      t.auxiliary('potential h', 'map', state);
      t.auxiliary('distances', 'array', rows.slice());
    };
    showPotential();

    // ---- the virtual source ------------------------------------------------
    const q = 'q';
    t.addNode(q, 'q', { x: 0.5, y: 0.04 });
    real.forEach((id, i) => {
      t.addEdge(`q${String(i)}`, q, id, 0);
    });
    // The three stages are the phases: find the potential, reweight by it, then run Dijkstra
    // from every node.
    t.line(3)
      .say(
        `Add a node q joined to every other by an arc of weight zero. It cannot change any ` +
          `distance between two real nodes — nothing leads back into it — but it does give every ` +
          `node a well-defined shortest distance from somewhere.`,
      )
      .phase('potentials');
    t.highlightNode([q], 'active');
    showPotential();

    // ---- Bellman-Ford from q ----------------------------------------------
    // h starts at zero everywhere because q reaches every node directly at cost zero; the rounds
    // only ever pull a value down.
    let changedAt = 0;
    for (let round = 1; round <= real.length; round++) {
      let changed = false;
      for (const arc of arcs) {
        const w = weight.get(arc.edgeId) ?? 0;
        const from = h.get(arc.from) ?? 0;
        if (from + w < (h.get(arc.to) ?? 0)) {
          h.set(arc.to, from + w);
          changed = true;
        }
      }
      if (!changed) break;
      changedAt = round;
      for (const id of real) t.setNodeMeta(id, 'h', h.get(id) ?? 0);
      t.line(6)
        .say(
          `Round ${String(round)}: every arc relaxed once. A node's h is the cheapest way to ` +
            `reach it from q, which is zero or less.`,
        )
        .highlightNode(
          real.filter((id) => (h.get(id) ?? 0) < 0),
          'compare',
        );
      showPotential();
    }

    // ---- the negative cycle check -----------------------------------------
    // This branch returns before 'reweight' and 'all pairs' are reached, so a graph with a
    // negative cycle is left holding 'potentials' alone and the axis stays plain. That is the
    // right outcome — the two stages the other labels name never happen — but it is a routine
    // draw rather than a rare one, since the weight range runs down to -3: seven of the first
    // sixty generated seeds take it, seed 1 among them.
    const stillFalling = arcs.filter(
      (arc) => (h.get(arc.from) ?? 0) + (weight.get(arc.edgeId) ?? 0) < (h.get(arc.to) ?? 0),
    );
    if (stillFalling.length > 0) {
      const arc = stillFalling[0];
      t.line(8)
        .say(
          `${name(arc?.from ?? q)}→${name(arc?.to ?? q)} still shortens after a full sweep, so ` +
            `there is a negative cycle. No potential exists and no shortest path does either: ` +
            `Johnson's stops here rather than returning nonsense.`,
        )
        .highlightEdge(
          stillFalling.map((one) => one.edgeId),
          'error',
        );
      showPotential();
      return t.finish();
    }
    // Written on every node, not only the ones a round moved: a graph where nothing shortens has
    // the potential zero everywhere, which is a result rather than the absence of one.
    for (const id of real) t.setNodeMeta(id, 'h', h.get(id) ?? 0);
    t.line(7)
      .say(
        changedAt === 0
          ? `Nothing shortened at all, so every h is zero and the reweighting will change nothing.`
          : `A full sweep shortens nothing further, so the potential is settled after ` +
              `${plural(changedAt, 'round')} and there is no negative cycle.`,
      )
      .highlightNode([], 'compare');
    showPotential();

    // q has done its job; the reweighting is about the real arcs only.
    for (let i = 0; i < real.length; i++) t.removeEdge(`q${String(i)}`);
    t.removeNode(q);
    t.line(9).say('q is not part of the answer, so it goes.').highlightNode([], 'active');
    showPotential();

    // ---- reweighting -------------------------------------------------------
    let lowest = Number.POSITIVE_INFINITY;
    for (const arc of arcs) {
      const w = weight.get(arc.edgeId) ?? 0;
      const shifted = w + (h.get(arc.from) ?? 0) - (h.get(arc.to) ?? 0);
      lowest = Math.min(lowest, shifted);
      t.setEdgeWeight(arc.edgeId, shifted);
    }
    t.line(10)
      .say(
        `Every arc u→v becomes w + h(u) − h(v). None can come out negative: h(v) is at most ` +
          `h(u) + w, or the sweep above would have shortened it further. The lowest here is ` +
          `${String(lowest === Number.POSITIVE_INFINITY ? 0 : lowest)}.`,
      )
      .phase('reweight');
    t.highlightEdge(
      arcs.map((arc) => arc.edgeId),
      'path',
    );
    showPotential();

    // ---- Dijkstra from every node -----------------------------------------
    t.highlightEdge([], 'path');
    // Its own sentence, for the same reason: a bare note would leave this frame narrated by the
    // reweighting step above it, and the tick says the run has moved on from that.
    t.line(12)
      .say(
        `Now one run of Dijkstra from each of the ${plural(real.length, 'node')} in turn, over ` +
          `the reweighted arcs, and the shift taken back off each answer at the end of the run.`,
      )
      .phase('all pairs');
    for (const start of real) {
      const dist = new Map<string, number>([[start, 0]]);
      const settled = new Set<string>();
      for (;;) {
        let next: string | null = null;
        let best = Number.POSITIVE_INFINITY;
        for (const id of real) {
          const d = dist.get(id);
          if (settled.has(id) || d === undefined || d >= best) continue;
          next = id;
          best = d;
        }
        if (next === null) break;
        settled.add(next);
        for (const { to, edgeId } of t.neighbors(next)) {
          const step = best + t.weight(edgeId);
          if (step < (dist.get(to) ?? Number.POSITIVE_INFINITY)) dist.set(to, step);
        }
      }
      // Undo the shift: a route from start to v was charged h(start) − h(v) too much.
      const undone = new Map<string, number>();
      for (const [id, d] of dist) undone.set(id, d - (h.get(start) ?? 0) + (h.get(id) ?? 0));
      rows.push(
        `${name(start)}: ${real
          .map((id) => `${name(id)}=${undone.has(id) ? String(undone.get(id)) : '∞'}`)
          .join(' ')}`,
      );
      t.line(14)
        .say(
          `From ${name(start)}, with every weight non-negative, Dijkstra settles each node in ` +
            `turn. Taking the shift back off gives the real distances.`,
        )
        .highlightNode([start], 'found');
      showPotential();
    }

    t.highlightNode([], 'found');
    t.line(17)
      .say(
        `All ${plural(real.length * real.length, 'pair')} answered: one Bellman-Ford to find the ` +
          `potential, then ${plural(real.length, 'run')} of Dijkstra. Floyd-Warshall would take ` +
          `V³ steps whatever the graph; this is cheaper whenever the graph is sparse.`,
      )
      .note('done');
    showPotential();
    return t.finish();
  },
});
