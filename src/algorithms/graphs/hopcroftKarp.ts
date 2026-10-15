import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { matchEdges, pairLabels, sidesOf } from './matching';

const source = `function hopcroftKarp(g: Graph, left: Node[]): Map<Node, Node> {
  const match = new Map<Node, Node>();               // right node -> the left node holding it
  for (;;) {
    const layer = new Map<Node, number>(), queue = [];
    for (const u of left) if (!isHeld(match, u)) { layer.set(u, 0); queue.push(u); }
    let goal = Infinity;                             // layers the shortest paths span: 2*goal - 1 edges
    while (queue.length > 0) {
      const u = queue.shift();
      if (layer.get(u) >= goal) continue;            // no point going past the shortest
      for (const v of g.neighbours(u)) {
        const holder = match.get(v);
        if (holder === undefined) goal = layer.get(u) + 1;      // a free right node: stop here
        else if (!layer.has(holder)) {
          layer.set(holder, layer.get(u) + 1);       // step back over the matched edge
          queue.push(holder);
        }
      }
    }
    if (goal === Infinity) return match;             // nothing left to augment
    for (const u of left) if (!isHeld(match, u)) claim(u, layer, match, g);
  }
}
`;

const OPTS = {
  kinds: ['bipartite'] as const,
  size: { min: 4, max: 12, default: 10 },
};

export const hopcroftKarp = defineAlgorithm({
  id: 'hopcroft-karp',
  name: 'Bipartite matching (Hopcroft-Karp)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(E·√V)', worst: 'O(E·√V)' }, space: 'O(V)' },
  tags: ['matching', 'bipartite', 'augmenting-path', 'layers', 'hopcroft-karp'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }, { density: 0 }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const name = (id: string) => t.label(id);
    const sides = sidesOf(t);

    if (sides === null) {
      t.line(1)
        .say(
          'This graph has an odd cycle, so its nodes cannot be split into two sides. Matching in ' +
            'a general graph needs a different algorithm.',
        )
        .highlightNode(t.ids(), 'error');
      t.auxiliary('result', 'map', { bipartite: false });
      return t.finish();
    }

    /** A right node to the left node currently holding it. */
    const match = new Map<string, string>();
    const held = () => new Set(match.values());
    const freeLeft = () => sides.left.filter((u) => !held().has(u));
    const show = (phase: number, paths: number) => {
      t.auxiliary('pairs', 'array', pairLabels(t, match));
      t.auxiliary('progress', 'map', { phase, matched: match.size, 'paths this phase': paths });
    };

    t.line(2)
      .say(
        'Kuhn looks for one augmenting path at a time. Hopcroft-Karp finds all the shortest ones ' +
          'at once: a breadth-first sweep works out how long the shortest is, and then every ' +
          'disjoint path of that length is taken in a single phase. Only O(√V) phases are needed.',
      )
      .highlightNode(sides.left, 'active');
    t.highlightNode(sides.right, 'visited');
    show(0, 0);

    for (let phase = 1; phase <= sides.left.length + 1; phase++) {
      // ---- the sweep: how far is the nearest free right node, layer by layer? ----
      const layer = new Map<string, number>(freeLeft().map((u) => [u, 0]));
      const queue = [...layer.keys()];
      let goal = Infinity;
      if (queue.length === 0) break;

      t.line(5)
        .say(
          `Phase ${String(phase)}. Sweep out from the ${String(queue.length)} unmatched left ` +
            `node${queue.length === 1 ? '' : 's'}, a layer at a time, to find how long the ` +
            'shortest augmenting path is.',
        )
        .highlightNode([...layer.keys()], 'error');
      // The phases the algorithm is named for: a sweep and its claims, O(√V) times over.
      t.line(5)
        .say(
          `Phase ${String(phase)}: the layers are fixed, and every augmenting path claimed from ` +
            `here is exactly as long as the shortest one — which is what lets a whole batch of ` +
            `them be taken at once.`,
        )
        .phase(`phase ${String(phase)}`);
      for (const [id, depth] of layer) t.setNodeMeta(id, 'layer', depth);

      while (queue.length > 0) {
        const u = queue.shift();
        if (u === undefined) break;
        const depth = layer.get(u) ?? 0;
        if (depth >= goal) continue;
        for (const { to: v, edgeId } of t.neighbors(u)) {
          const holder = match.get(v);
          if (holder === undefined) {
            if (goal === Infinity) {
              goal = depth + 1;
              // `goal` counts layers of left nodes, not edges: each layer crossed is an
              // unmatched edge plus the matched edge stepped back over, so 2*goal - 1 edges.
              const edgesOut = 2 * goal - 1;
              t.line(12)
                .say(
                  `${name(v)} is free, reached from layer ${String(depth)}: each layer crossed ` +
                    'costs an unmatched edge and a matched one, so with this last unmatched ' +
                    `edge the path is ${String(edgesOut)} edge${edgesOut === 1 ? '' : 's'} ` +
                    'long — always odd. Every augmenting path this phase will be that long.',
                )
                .highlightEdge([edgeId], 'compare');
            }
          } else if (!layer.has(holder)) {
            layer.set(holder, depth + 1);
            queue.push(holder);
            t.line(14)
              .say(`${name(v)} is held by ${name(holder)}, which joins the next layer.`)
              .setNodeMeta(holder, 'layer', depth + 1);
          }
        }
      }

      if (goal === Infinity) {
        t.line(19)
          .say(
            `The sweep reached no free right node, so no augmenting path is left: the matching ` +
              `of ${String(match.size)} is as large as it can be.`,
          )
          .highlightNode([], 'error');
        break;
      }

      // ---- the claims: every disjoint path of exactly that length, in one go ----
      const used = new Set<string>();
      let found = 0;
      /**
       * Walks one shortest path and takes it. A right node is marked used the moment it is
       * tried and never unmarked, which is what keeps this phase's paths disjoint and the
       * whole phase linear: a node that failed once cannot help a later path either.
       */
      const claim = (u: string, depth: number): boolean => {
        for (const { to: v } of t.neighbors(u)) {
          if (used.has(v)) continue;
          const holder = match.get(v);

          if (holder === undefined) {
            // a free right node ends the path, but only at the distance the sweep agreed
            if (depth + 1 !== goal) continue;
            used.add(v);
            match.set(v, u);
            t.line(20)
              .say(`${name(u)} takes the free ${name(v)}: one shortest path claimed.`)
              .highlightEdge(matchEdges(t, match), 'found');
            return true;
          }

          if (layer.get(holder) !== depth + 1) continue; // not a step along a shortest path
          used.add(v);
          if (claim(holder, depth + 1)) {
            match.set(v, u);
            t.line(20)
              .say(`${name(holder)} moved along, so ${name(u)} takes ${name(v)}.`)
              .highlightEdge(matchEdges(t, match), 'found');
            return true;
          }
        }
        return false;
      };

      for (const u of freeLeft()) {
        if (claim(u, 0)) found++;
      }
      const pathEdges = 2 * goal - 1;
      t.line(20)
        .say(
          `Phase ${String(phase)} claimed ${String(found)} disjoint path${found === 1 ? '' : 's'} ` +
            `of ${String(pathEdges)} edge${pathEdges === 1 ? '' : 's'}` +
            `${found === 1 ? '' : ' each'}, taking the matching to ${String(match.size)}.`,
        )
        .highlightEdge(matchEdges(t, match), 'found');
      show(phase, found);
      if (found === 0) break; // the sweep promised a path and none was taken: stop rather than spin
    }

    for (const id of t.ids()) t.setNodeMeta(id, 'layer', null);
    const free = freeLeft();
    t.line(19)
      .say(
        `The largest matching has ${String(match.size)} pairs` +
          (free.length === 0
            ? ', and every node on the left has a partner.'
            : `, leaving ${free.map((id) => name(id)).join(', ')} unmatched. A sweep from ` +
              'them reached no free node on the right, which is what says no larger matching exists.'),
      )
      .highlightNode([], 'active');
    t.highlightNode([], 'visited');
    t.highlightNode([], 'error');
    t.highlightEdge([], 'compare');
    t.highlightEdge(matchEdges(t, match), 'found');
    t.auxiliary('pairs', 'array', pairLabels(t, match));
    t.line(19).auxiliary('result', 'map', { bipartite: true, size: match.size });
    return t.finish();
  },
});
