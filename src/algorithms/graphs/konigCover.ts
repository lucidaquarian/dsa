import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { matchEdges, pairLabels, sidesOf } from './matching';

const source = `function minCover(g: Graph, left: Node[], right: Node[]): Node[] {
  const match = matching(g, left);                  // the largest matching, first
  const free = left.filter((u) => !isHeld(match, u));
  const seen = new Set<Node>(free), queue = [...free];
  while (queue.length > 0) {                        // alternating walk out of the free nodes
    const u = queue.shift();
    for (const v of g.neighbours(u)) {              // leaving u, only unmatched edges count
      if (seen.has(v) || match.get(v) === u) continue;
      seen.add(v);
      const holder = match.get(v);                  // and come back along the matched one
      if (holder !== undefined && !seen.has(holder)) { seen.add(holder); queue.push(holder); }
    }
  }
  return [...left.filter((u) => !seen.has(u)), ...right.filter((v) => seen.has(v))];
}
`;

const OPTS = {
  kinds: ['bipartite'] as const,
  size: { min: 4, max: 12, default: 8 },
};

/** Kuhn's algorithm again, quietly: this page is about what comes after it. */
function maximumMatching(t: GraphTracer, left: string[]): Map<string, string> {
  const match = new Map<string, string>();
  const extend = (u: string, seen: Set<string>): boolean => {
    for (const { to: v } of t.neighbors(u)) {
      if (seen.has(v)) continue;
      seen.add(v);
      const holder = match.get(v);
      if (holder === undefined || extend(holder, seen)) {
        match.set(v, u);
        return true;
      }
    }
    return false;
  };
  for (const u of left) extend(u, new Set());
  return match;
}

export const konigCover = defineAlgorithm({
  id: 'konig-cover',
  name: "Minimum vertex cover (König's theorem)",
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(V·E)', worst: 'O(V·E)' }, space: 'O(V)' },
  tags: ['vertex-cover', 'matching', 'bipartite', 'duality', 'konig'],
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
          "König's theorem is about bipartite graphs, and this one has an odd cycle. In a " +
            'general graph the smallest cover can be larger than the largest matching.',
        )
        .highlightNode(t.ids(), 'error');
      t.auxiliary('result', 'map', { bipartite: false });
      return t.finish();
    }

    t.line(1)
      .say(
        'A vertex cover is a set of nodes touching every edge. Every edge of a matching needs a ' +
          'node of its own in any cover, so no cover is smaller than the largest matching. In a ' +
          'bipartite graph the two are always equal, and the matching says which nodes to take.',
      )
      .highlightNode(sides.left, 'active');
    t.highlightNode(sides.right, 'visited');

    const match = maximumMatching(t, sides.left);
    const held = new Set(match.values());
    t.line(2)
      .say(
        `The largest matching has ${String(match.size)} pairs, so the smallest cover has ` +
          `${String(match.size)} nodes. Which ${String(match.size)} is what the walk below decides.`,
      )
      .highlightEdge(matchEdges(t, match), 'found');
    t.auxiliary('pairs', 'array', pairLabels(t, match));

    const free = sides.left.filter((u) => !held.has(u));
    const opening = t
      .line(3)
      .say(
        free.length === 0
          ? 'Every node on the left is matched, so the walk starts nowhere and the cover is ' +
              'simply the whole left side.'
          : `${free.map((id) => name(id)).join(', ')} on the left ${free.length === 1 ? 'is' : 'are'} ` +
              'unmatched. Walk out from there, along unmatched edges going right and matched edges ' +
              'coming back, and see what can be reached.',
      );
    /**
     * Only the branch that has a walk is labelled. With every left node matched the queue starts
     * empty and the loop below never runs, so there is no walk for a label to name and the two
     * events after this one are the whole of the stretch a 'walk out' tick would bracket. That
     * leaves 'cover' on its own there, and one note is a plain axis — the right outcome for a run
     * whose only stage is reading the cover off. A matched left side is the common draw rather
     * than the exception: at the schema's smallest bipartite graphs it is every seed.
     */
    if (free.length > 0) opening.phase('walk out');
    t.highlightNode(free, 'error');

    const seen = new Set(free);
    const queue = [...free];
    while (queue.length > 0) {
      const u = queue.shift();
      if (u === undefined) break;
      t.line(5).pointer('at', u);
      for (const { to: v, edgeId } of t.neighbors(u)) {
        if (seen.has(v) || match.get(v) === u) continue;
        seen.add(v);
        t.line(8)
          .say(`${name(u)} → ${name(v)} is not a matched edge, so ${name(v)} is reachable.`)
          .highlightEdge([edgeId], 'compare');
        const holder = match.get(v);
        if (holder !== undefined && !seen.has(holder)) {
          seen.add(holder);
          queue.push(holder);
          t.line(11)
            .say(`${name(v)} is held by ${name(holder)}, so step back along that pair.`)
            .highlightNode([...seen], 'error');
        }
      }
    }

    const cover = [
      ...sides.left.filter((u) => !seen.has(u)),
      ...sides.right.filter((v) => seen.has(v)),
    ];
    // the whole claim, checked rather than asserted: no edge escapes the cover
    const inCover = new Set(cover);
    const uncovered = new Set<string>();
    for (const u of t.ids())
      for (const { to: v, edgeId } of t.neighbors(u))
        if (!inCover.has(u) && !inCover.has(v)) uncovered.add(edgeId);

    t.pointer('at', null);
    // The axis marks the stages the reader cannot see the start of: the walk, where there is one,
    // and the cover, read off once the walk is done.
    t.line(14)
      .say(
        `Reached: ${[...seen].map((id) => name(id)).join(', ') || 'nothing'}. Take the left nodes ` +
          'the walk did *not* reach, and the right nodes it did.',
      )
      .phase('cover');
    t.highlightNode([...seen], 'muted');
    t.line(14)
      .say(
        `The cover is ${cover.map((id) => name(id)).join(', ')} — ${String(cover.length)} nodes ` +
          `for a matching of ${String(match.size)}, exactly as the theorem says` +
          (uncovered.size === 0
            ? `, and every one of the ${String(t.edgeIds().length)} edges has an end in it.`
            : `, but ${String(uncovered.size)} edges are uncovered, which should never happen.`),
      )
      .highlightNode(cover, 'found');
    // the walk's own colouring would otherwise read as part of the answer
    for (const style of ['active', 'visited', 'error', 'muted'] as const)
      t.highlightNode([], style);
    t.highlightEdge([], 'compare');
    t.highlightEdge(matchEdges(t, match), 'found');
    t.line(14).auxiliary('result', 'map', {
      bipartite: true,
      matching: match.size,
      cover: cover.length,
      uncovered: uncovered.size,
    });
    t.auxiliary(
      'cover',
      'array',
      cover.map((id) => name(id)),
    );
    return t.finish();
  },
});
