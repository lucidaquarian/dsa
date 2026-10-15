import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { buildResidual, flowTable, flowValue, type Residual } from './flow';
import { generateGraphInput, graphSchema, type GraphInput } from './input';

const source = `function dinic(g: Residual, s: Node, t: Node): number {
  let total = 0;
  for (;;) {
    const level = new Map([[s, 0]]), queue = [s];
    while (queue.length > 0) {
      const u = queue.shift();
      for (const v of g.neighbours(u))
        if (!level.has(v) && g.left(u, v) > 0) {
          level.set(v, level.get(u) + 1);
          queue.push(v);
        }
    }
    if (!level.has(t)) return total;              // t out of reach: nothing left to send
    const push = (u: Node, room: number): number => {
      if (u === t) return room;
      for (const v of g.neighbours(u)) {
        if (level.get(v) !== level.get(u) + 1) continue;
        const spare = Math.min(room, g.left(u, v));
        if (spare === 0) continue;
        const sent = push(v, spare);
        if (sent > 0) { g.push(u, v, sent); return sent; }
      }
      level.set(u, -1);                           // dead end: never come back here
      return 0;
    };
    for (;;) {
      const sent = push(s, Infinity);
      if (sent === 0) break;                      // blocking flow reached
      total += sent;
    }
  }
}
`;

/** Distance from the source over arcs that still have room, or null when the sink is cut off. */
function levelGraph(r: Residual, s: string): Map<string, number> {
  const level = new Map<string, number>([[s, 0]]);
  const queue = [s];
  while (queue.length > 0) {
    const u = queue.shift();
    if (u === undefined) break;
    for (const { to: v, edgeId } of r.tracer.neighbors(u)) {
      if (level.has(v) || r.left(edgeId) === 0) continue;
      level.set(v, (level.get(u) ?? 0) + 1);
      queue.push(v);
    }
  }
  return level;
}

const OPTS = { kinds: ['flow'] as const, size: { min: 4, max: 9, default: 7 } };

export const dinic = defineAlgorithm({
  id: 'dinic',
  name: 'Max flow: Dinic',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(E)', average: 'O(V²·E)', worst: 'O(V²·E)' },
    space: 'O(V + E)',
  },
  tags: ['max-flow', 'residual', 'level-graph', 'blocking-flow', 'network'],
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
    /** Phases are capped so a pathological network cannot produce an unusable trace. */
    const LIMIT = 20;
    let total = 0;
    let phases = 0;
    let paths = 0;
    /** Dead-end reports this phase, and how many different nodes they were. Striking a node
     *  off means the two agree; a search that kept walking into the same dead end would
     *  report it several times over. */
    let struckReports = 0;
    let struckNodes = 0;

    const show = () => {
      t.auxiliary('flow', 'map', { ...flowTable(r), total });
      t.auxiliary('phases', 'map', {
        phase: phases,
        'paths this phase': paths,
        'sink at level': '—',
        'dead-end reports': struckReports,
        'nodes struck off': struckNodes,
      });
    };
    const showLevels = (level: Map<string, number>) => {
      t.auxiliary('flow', 'map', { ...flowTable(r), total });
      t.auxiliary('phases', 'map', {
        phase: phases,
        'paths this phase': paths,
        'sink at level': level.get(sink) ?? 'unreachable',
        'dead-end reports': struckReports,
        'nodes struck off': struckNodes,
      });
    };

    t.line(2)
      .say(
        `Edmonds-Karp finds one shortest route at a time. Dinic finds them a layer at a time: ` +
          `label every node with its distance from ${name(s)}, then send as much as will go ` +
          `while only ever stepping one layer further from the source.`,
      )
      .highlightNode([s, sink], 'active');
    show();

    if (s === sink) {
      // One node, so it is both the source and the sink. `push` then returns the room it was
      // given without consuming any arc — Infinity — so the blocking-flow loop never saw 0 and
      // never ended: 20,000 identical "Sent Infinity along a route" steps until the engine's
      // ceiling tripped and the page produced no trace at all. The other three flow pages
      // survived the same network only because their round counter caps augmentations, which
      // Dinic's inner loop has no equivalent of. Such a network is below this page's declared
      // minimum and refused at both doors now; this answers it rather than spinning.
      t.line(15)
        .say(`${name(s)} is both the source and the sink, so there is no flow to send.`)
        .note('nothing to send');
      show();
      return t.finish();
    }

    for (;;) {
      if (phases >= LIMIT) break;
      // ---- the level graph -------------------------------------------------
      const level = levelGraph(r, s);
      phases++;
      paths = 0;
      // The panel is refreshed before the labels are written, not after: otherwise the levels
      // appear on the drawing several frames before the phase counter catches up with them.
      showLevels(level);
      for (const id of t.ids()) t.setNodeMeta(id, 'L', level.get(id) ?? null);
      // The phases of the run are Dinic's own phases: one level graph and the blocking flow on it.
      t.line(4)
        .say(
          `Phase ${String(phases)}: breadth-first from ${name(s)} over arcs that still have room, ` +
            `labelling each node with how many arcs away it is.`,
        )
        .phase(`phase ${String(phases)}`);
      t.highlightNode(
        t.ids().filter((id) => level.has(id)),
        'visited',
      );
      showLevels(level);

      if (!level.has(sink)) {
        t.line(13)
          .say(
            `${name(sink)} cannot be reached at all any more, so no route remains and the flow ` +
              `is final. The nodes still labelled are exactly the source side of a minimum cut.`,
          )
          .note('done');
        showLevels(level);
        break;
      }

      // ---- the blocking flow ----------------------------------------------
      const dead = new Set<string>();
      struckReports = 0;
      struckNodes = 0;
      const inLevelGraph = (u: string, v: string): boolean =>
        !dead.has(v) && (level.get(v) ?? -1) === (level.get(u) ?? -1) + 1;

      let route: string[] = [];
      const push = (u: string, room: number, path: string[]): number => {
        if (u === sink) {
          route = path;
          return room;
        }
        for (const { to: v, edgeId } of t.neighbors(u)) {
          if (!inLevelGraph(u, v) || r.left(edgeId) === 0) continue;
          const spare = Math.min(room, r.left(edgeId));
          const sent = push(v, spare, [...path, v]);
          if (sent > 0) {
            r.push(u, v, sent);
            return sent;
          }
        }
        // Nothing leaves u within the level graph, so no later search should come back to it.
        dead.add(u);
        struckReports++;
        struckNodes = dead.size;
        t.line(23)
          .say(`${name(u)} leads nowhere in this layer graph, so it is struck off for the phase.`)
          .highlightNode([...dead], 'muted');
        return 0;
      };

      for (;;) {
        route = [];
        const sent = push(s, Number.POSITIVE_INFINITY, [s]);
        if (sent === 0) {
          t.line(28)
            .say(
              paths === 0
                ? `Nothing more will go through this layer graph at all.`
                : `No route is left in this layer graph: the phase's flow is blocking. Rebuild ` +
                    `the layers and see whether ${name(sink)} has moved further away.`,
            )
            .highlightNode([], 'muted');
          showLevels(level);
          break;
        }
        total += sent;
        paths++;
        t.line(29)
          .say(
            `Sent ${String(sent)} along a route that steps down one layer at a time. ` +
              `${plural(total, 'unit')} in all so far.`,
          )
          .highlightNode(route, 'found');
        showLevels(level);
      }
    }

    t.highlightNode([], 'visited');
    t.highlightNode([], 'found');
    t.highlightNode([], 'muted');
    t.line(13)
      .say(
        `Maximum flow ${String(flowValue(r))}, found in ${plural(phases, 'phase')}. Each phase ` +
          `leaves ${name(sink)} strictly further from ${name(s)} than the last, and it can only ` +
          `get so far away, which is the bound Ford-Fulkerson has no version of.`,
      )
      .note('done');
    show();
    return t.finish();
  },
});
