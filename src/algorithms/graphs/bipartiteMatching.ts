import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import { matchEdges, pairLabels, sidesOf } from './matching';

const source = `function matching(g: Graph, left: Node[]): Map<Node, Node> {
  const match = new Map<Node, Node>();           // a right node to the left node holding it
  for (const u of left) tryToMatch(u, new Set(), match, g);
  return match;
}

function tryToMatch(u: Node, seen: Set<Node>, match: Map<Node, Node>, g: Graph): boolean {
  for (const v of g.neighbours(u)) {
    if (seen.has(v)) continue;                   // already offered to v this round
    seen.add(v);
    const holder = match.get(v);
    if (holder === undefined || tryToMatch(holder, seen, match, g)) {
      match.set(v, u);                           // take v, moving its holder along
      return true;
    }
  }
  return false;
}
`;

const OPTS = {
  kinds: ['bipartite'] as const,
  size: { min: 4, max: 12, default: 8 },
};

export const bipartiteMatching = defineAlgorithm({
  id: 'bipartite-matching',
  name: 'Bipartite matching (Kuhn)',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(E)', average: 'O(V·E)', worst: 'O(V·E)' }, space: 'O(V)' },
  tags: ['matching', 'bipartite', 'augmenting-path', 'kuhn', 'assignment'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  // A sparse graph makes the interesting case common: about a third of seeds have no
  // perfect matching, which is where the augmenting-path argument earns its keep.
  generateInput: (seed) =>
    generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }, { density: 0 }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const name = (id: string) => t.label(id);
    const sides = sidesOf(t);

    if (sides === null) {
      t.line(1)
        .say(
          'This graph has an odd cycle, so its nodes cannot be split into two sides and there is ' +
            'nothing here to match. Matching in a general graph needs a different algorithm.',
        )
        .highlightNode(t.ids(), 'error');
      t.auxiliary('result', 'map', { bipartite: false });
      return t.finish();
    }

    /** A right node to the left node currently holding it. */
    const match = new Map<string, string>();
    const show = () => {
      t.auxiliary('pairs', 'array', pairLabels(t, match));
      t.auxiliary('size', 'map', { matched: match.size, of: sides.left.length });
    };

    t.line(2)
      .say(
        `A matching pairs nodes off so that no node is in two pairs. The left side has ` +
          `${String(sides.left.length)} nodes and the right ${String(sides.right.length)}; the ` +
          'question is how many pairs can be made at once.',
      )
      .highlightNode(sides.left, 'active');
    t.highlightNode(sides.right, 'visited');
    show();

    const tryToMatch = (u: string, seen: Set<string>, depth: number): boolean => {
      for (const { to: v } of t.neighbors(u)) {
        if (seen.has(v)) {
          t.line(9)
            .say(`${name(v)} has already been offered to on this attempt: skip it.`)
            .note('seen');
          continue;
        }
        seen.add(v);
        const holder = match.get(v);
        if (holder === undefined) {
          t.line(12)
            .say(`${name(v)} is free, so ${name(u)} takes it.`)
            .pointer('at', v);
          match.set(v, u);
          t.line(13).highlightEdge(matchEdges(t, match), 'found');
          show();
          return true;
        }
        t.line(12)
          .say(
            `${name(v)} is already held by ${name(holder)}. Ask ${name(holder)} to move ` +
              `somewhere else, and if it can, ${name(u)} takes ${name(v)}.`,
          )
          .pointer('at', v);
        if (depth > sides.left.length) return false; // the seen set bounds this, but be safe
        if (tryToMatch(holder, seen, depth + 1)) {
          match.set(v, u);
          t.line(13)
            .say(`${name(holder)} moved, so ${name(u)} takes ${name(v)}.`)
            .highlightEdge(matchEdges(t, match), 'found');
          show();
          return true;
        }
        t.line(17)
          .say(`${name(holder)} had nowhere else to go, so ${name(v)} stays with it.`)
          .note('no room');
      }
      return false;
    };

    for (const u of sides.left) {
      t.line(3)
        .say(`Try to find a partner for ${name(u)}.`)
        .pointer('at', u);
      const before = match.size;
      tryToMatch(u, new Set(), 0);
      if (match.size === before)
        t.line(17)
          .say(`Nothing could be rearranged to free a partner for ${name(u)}: it stays unmatched.`)
          .note('unmatched');
    }

    t.pointer('at', null);
    const free = sides.left.filter((u) => ![...match.values()].includes(u));
    t.line(4)
      .say(
        `The largest matching here has ${String(match.size)} pairs` +
          (free.length === 0
            ? ', and every node on the left has a partner.'
            : `, leaving ${free.map((id) => name(id)).join(', ')} on the left with none. No ` +
              'rearrangement does better: an augmenting path was looked for from each of them ' +
              'and none exists.'),
      )
      .highlightNode([], 'active');
    t.highlightNode([], 'visited');
    t.highlightEdge(matchEdges(t, match), 'found');
    show();
    t.line(4).auxiliary('result', 'map', { bipartite: true, size: match.size });
    return t.finish();
  },
});
