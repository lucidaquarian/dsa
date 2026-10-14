import { plural } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { createRng } from '@/engine/random';
import { graphSchema, startNode, targetNode, type GraphInput } from './input';

const source = `function bidirectionalBfs(g: Graph, s: Node, t: Node): number {
  if (s === t) return 0;
  let front = [s], back = [t];
  let seenFront = new Map([[s, 0]]), seenBack = new Map([[t, 0]]);
  while (front.length > 0 && back.length > 0) {
    if (front.length > back.length) {                   // expand the smaller side
      [front, back] = [back, front];
      [seenFront, seenBack] = [seenBack, seenFront];
    }
    const next: Node[] = [];
    for (const u of front) {
      const d = seenFront.get(u) ?? 0;
      for (const v of g.neighbours(u)) {
        if (seenBack.has(v)) return d + 1 + (seenBack.get(v) ?? 0);  // the two met
        if (!seenFront.has(v)) {
          seenFront.set(v, d + 1);
          next.push(v);
        }
      }
    }
    front = next;
  }
  return -1;
}
`;

const OPTS = {
  kinds: ['connected'] as const,
  presets: ['classic-7'],
  directed: false,
  weighted: false,
  // Up to twelve: the generator builds three to five leaves, a three or four node corridor, a
  // start and a goal, which comes to twelve at its widest. It declared ten.
  size: { min: 5, max: 12, default: 8 },
};

export const bidirectionalBfs = defineAlgorithm({
  id: 'bidirectional-bfs',
  name: 'Bidirectional BFS',
  category: 'graph',
  structure: 'graph',
  complexity: { time: { best: 'O(1)', average: 'O(b^(d/2))', worst: 'O(V + E)' }, space: 'O(V)' },
  tags: ['shortest-path', 'unweighted', 'meet-in-the-middle'],
  source: { ts: source },
  inputSchema: graphSchema({ ...OPTS, kinds: [...OPTS.kinds] }),
  /**
   * A graph built to show the thing the page is about. The generic connected graphs are small
   * and uniform: the two frontiers stay the same size, the smaller-side rule never fires, and
   * the goal sits two hops away, so the searches meet before either has grown at all.
   *
   * This is a dumbbell — a bushy hub at the start, a corridor, and a sparse far end. Expanding
   * the start side costs several nodes at once while the goal side costs one, so the rule binds
   * on every seed, and the corridor makes the path long enough for meeting in the middle to
   * mean something.
   */
  generateInput: (seed) => {
    const rng = createRng(seed);
    const leaves = rng.int(3, 5);
    const corridor = rng.int(3, 4);
    const nodes: GraphSpec['nodes'] = [];
    const edges: GraphSpec['edges'] = [];

    let next = 0;
    const add = (x: number, y: number): string => {
      const id = `n${String(next)}`;
      nodes.push({ id, label: String.fromCharCode(65 + next), pos: { x, y } });
      next++;
      return id;
    };

    const s = add(0.18, 0.5);
    for (let i = 0; i < leaves; i++) {
      edges.push({ from: s, to: add(0.04, (i + 0.5) / leaves) });
    }
    let prev = s;
    for (let i = 0; i < corridor; i++) {
      const mid = add(0.32 + (0.5 * (i + 1)) / (corridor + 1), 0.5);
      edges.push({ from: prev, to: mid });
      prev = mid;
    }
    // One spur off the far end, so that side has something to expand without being bushy.
    const spur = add(0.86, 0.22);
    const goal = add(0.94, 0.62);
    edges.push({ from: prev, to: goal });
    edges.push({ from: goal, to: spur });

    return { graph: { directed: false, weighted: false, nodes, edges } };
  },
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false, weighted: false });
    const s = startNode(input.graph);
    const goal = targetNode(input.graph);
    if (s === null || goal === null) return t.finish();

    /** Distance from each end, so a meeting point can be turned into a path length. */
    const fromStart = new Map<string, number>([[s, 0]]);
    const fromGoal = new Map<string, number>([[goal, 0]]);
    let frontA: string[] = [s];
    let frontB: string[] = [goal];
    let distA = new Map(fromStart);
    let distB = new Map(fromGoal);
    let labelA = 'start';
    let labelB = 'goal';
    let expanded = 0;
    let meeting: string | null = null;
    let answer = -1;

    t.pointer('start', s);
    t.pointer('goal', goal);
    t.line(3).say(
      `One search from ${t.label(s)} outwards reaches everything within d steps, which is ` +
        'roughly b^d nodes for a branching factor b. Two searches, one from each end, each only ' +
        'have to reach halfway — so together they touch about 2·b^(d/2) nodes instead. For a ' +
        'wide graph and a long path that is an enormous difference, and it is the same idea as ' +
        'meeting in the middle anywhere else.',
    );

    if (s === goal) {
      // On every other input the opening step armed above is emitted by `mark()` below. This
      // branch returns before reaching it, so it is emitted here instead: a step armed and never
      // emitted is what the tracer refuses at the next `line()`, which is why the one answer
      // this page wrote code to report — a distance of 0 — could not be reached at all.
      t.highlightNode([s], 'compare');
      t.line(2)
        .say('Start and goal are the same node; the distance is 0.')
        .highlightNode([s], 'found');
      t.auxiliary('search', 'map', { distance: 0, expanded: 0 });
      return t.finish();
    }

    const mark = (): void => {
      t.highlightNode([...distA.keys()], 'visited');
      t.highlightNode([...distB.keys()], 'path');
      t.auxiliary('frontiers', 'map', {
        [labelA]: frontA.map((id) => t.label(id)).join(' ') || '—',
        [labelB]: frontB.map((id) => t.label(id)).join(' ') || '—',
      });
    };
    mark();

    while (frontA.length > 0 && frontB.length > 0 && meeting === null) {
      /** Always grow the smaller frontier: the saving comes from neither side running away. */
      if (frontA.length > frontB.length) {
        [frontA, frontB] = [frontB, frontA];
        [distA, distB] = [distB, distA];
        [labelA, labelB] = [labelB, labelA];
        /**
         * `say` only attaches its message to the next event emitted, so a narration with no
         * event after it is silently replaced by the following one. This step has nothing to
         * draw, so it needs a note of its own or it never becomes a frame at all.
         */
        t.line(6)
          .say(
            `The ${labelB} frontier has grown larger, so expand the ${labelA} one instead. ` +
              'Always growing the smaller side is what keeps either from running away, and it ' +
              'is the whole reason the two halves stay balanced.',
          )
          .note('swap sides');
      }

      const next: string[] = [];
      for (const u of frontA) {
        expanded++;
        t.line(11)
          .say(`Expand ${t.label(u)}, on the ${labelA} frontier.`)
          .highlightNode([u], 'active');
        for (const nb of t.neighbors(u)) {
          if (distB.has(nb.to)) {
            meeting = nb.to;
            answer = (distA.get(u) ?? 0) + 1 + (distB.get(nb.to) ?? 0);
            t.line(14)
              .say(
                `${t.label(nb.to)} has already been reached from the other end. The two searches ` +
                  `have met, and the path length is ${String(distA.get(u) ?? 0)} + 1 + ` +
                  `${String(distB.get(nb.to) ?? 0)} = ${String(answer)}.`,
              )
              .highlightEdge([nb.edgeId], 'found');
            break;
          }
          if (!distA.has(nb.to)) {
            distA.set(nb.to, (distA.get(u) ?? 0) + 1);
            next.push(nb.to);
          }
        }
        if (meeting !== null) break;
      }
      if (meeting !== null) break;
      frontA = next;
      mark();
    }

    t.highlightNode([], 'active');
    if (meeting === null) {
      t.line(23)
        .say('One frontier ran out with the two never touching, so no path joins them.')
        .auxiliary('search', 'map', { distance: -1, expanded });
      return t.finish();
    }

    t.line(14)
      .say(
        `They met at ${t.label(meeting)}, ${plural(answer, 'step')} apart. ` +
          `${plural(expanded, 'node')} had to be expanded to find it; a single search from one ` +
          'end would have had to reach the whole of that distance on its own. The catch is that ' +
          'the goal must be known in advance, which rules this out whenever the search is for ' +
          'something rather than somewhere.',
      )
      .highlightNode([meeting], 'found');
    t.auxiliary('search', 'map', {
      distance: answer,
      'met at': t.label(meeting),
      'nodes expanded': expanded,
    });
    return t.finish();
  },
});
