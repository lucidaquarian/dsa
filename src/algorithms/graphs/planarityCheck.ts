import { plural } from '@/engine/describe';
import { defineAlgorithm, type InputSchema } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { CUBE, EXAMPLES, EXAMPLE_NAMES, PETERSEN, SUBDIVIDED } from './planarityInput';

const source = `function obstructions(g: Graph): string[] {
  const found: string[] = [];
  const [V, E] = [g.nodes.length, g.edges.length];
  if (V >= 3 && E > 3 * V - 6) found.push('more edges than Euler allows');
  if (V >= 3 && noTriangle(g) && E > 2 * V - 4) found.push('too many without triangles');
  const h = suppressDegreeTwo(g);
  for (const five of subsets(h.nodes, 5)) {
    if (allJoined(h, five)) found.push('a K5');
  }
  for (const [a, b] of splits(h.nodes)) {
    if (allJoinedAcross(h, a, b)) found.push('a K3,3');
  }
  return found;
}
`;

/**
 * What is actually true about each example, which is not what the test above decides. Two of
 * these graphs pass the test; only one of those two is planar.
 */
const TRUTH: Record<string, string> = {
  [CUBE]:
    'The cube is planar, and the drawing on screen already proves it: no two edges cross. ' +
    'Passing this test did not establish that — it simply failed to find a reason against it.',
  [PETERSEN]:
    'The Petersen graph is not planar. It holds a subdivision of K3,3 whose branch paths run ' +
    'through vertices of degree three, and suppressing degree-two vertices cannot expose that. ' +
    'Kuratowski asks for subdivisions; this page only ever looks for the two graphs themselves.',
};

export interface PlanarityInput {
  example: string;
}

const schema: InputSchema = {
  fields: [
    {
      kind: 'select',
      key: 'example',
      label: 'Graph',
      options: EXAMPLE_NAMES,
      default: SUBDIVIDED,
    },
  ],
};

const combinations = <T>(items: readonly T[], k: number): T[][] => {
  const out: T[][] = [];
  const pick: T[] = [];
  const go = (at: number): void => {
    if (pick.length === k) {
      out.push([...pick]);
      return;
    }
    if (at >= items.length) return;
    const item = items[at];
    if (item !== undefined) {
      pick.push(item);
      go(at + 1);
      pick.pop();
    }
    go(at + 1);
  };
  go(0);
  return out;
};

/**
 * Every way to split six of the nodes three against three, each counted once: the six are chosen
 * first, and the first side always holds the lowest of those six. Choosing the first side out of
 * all the nodes instead would skip every six that leaves out the lowest node of the graph, and so
 * miss a K3,3 that happens to avoid it.
 */
const splits = (ids: readonly string[]): [string[], string[]][] => {
  const out: [string[], string[]][] = [];
  for (const six of combinations(ids, 6)) {
    for (const a of combinations(six, 3)) {
      if (a[0] !== six[0]) continue;
      out.push([a, six.filter((id) => !a.includes(id))]);
    }
  }
  return out;
};

export const planarityCheck = defineAlgorithm({
  id: 'planarity-check',
  name: 'Planarity: looking for an obstruction',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V⁶)', average: 'O(V⁶)', worst: 'O(V⁶)' },
    space: 'O(V + E)',
  },
  tags: ['planarity', 'euler', 'kuratowski', 'conceptual'],
  source: { ts: source },
  inputSchema: schema,
  generateInput: (seed): PlanarityInput => ({
    example: EXAMPLE_NAMES[seed % EXAMPLE_NAMES.length] ?? SUBDIVIDED,
  }),
  run(input: PlanarityInput) {
    const spec = EXAMPLES[input.example] ?? EXAMPLES[SUBDIVIDED];
    if (!spec)
      return GraphTracer.fromSpec({
        directed: false,
        weighted: false,
        nodes: [],
        edges: [],
      }).finish();
    const t = GraphTracer.fromSpec(spec);
    // A model of the graph kept alongside the tracer, because the suppression step below really
    // does remove nodes and join their neighbours up.
    let nodes = spec.nodes.map((n) => n.id);
    let links = spec.edges.map((e, i) => ({ id: `e${String(i)}`, a: e.from, b: e.to }));
    const V = nodes.length;
    const E = links.length;
    const joined = (x: string, y: string): boolean =>
      links.some((l) => (l.a === x && l.b === y) || (l.a === y && l.b === x));
    const found: string[] = [];

    t.line(3)
      .say(
        `${plural(V, 'node')} and ${plural(E, 'edge')}. Planar or not, no drawing decides it: ` +
          `look instead for something a planar graph cannot contain.`,
      )
      .note('start');

    // ---- what Euler's formula forbids ---------------------------------------------------------
    const limit = 3 * V - 6;
    const over = V >= 3 && E > limit;
    if (over) found.push('more edges than Euler allows');
    // The phases are the questions this page asks in turn: what Euler forbids, then the
    // subdivisions stripped out, then each of Kuratowski's two graphs, then the verdict. Each
    // note goes immediately before the work it names, this one included.
    t.line(4).phase('Euler');
    t.line(4)
      .say(
        `A planar graph on ${String(V)} nodes has at most 3V − 6 = ${String(limit)} edges, ` +
          `because every face needs three edges and every edge borders two faces. ` +
          `${String(E)} ${over ? `is more than that, so it cannot be drawn flat.` : `is within that, which settles nothing.`}`,
      )
      .highlightNode(over ? nodes : [], 'error');

    const triangle = nodes.some((x) =>
      nodes.some(
        (y) =>
          y !== x &&
          joined(x, y) &&
          nodes.some((z) => z !== x && z !== y && joined(y, z) && joined(z, x)),
      ),
    );
    const tight = 2 * V - 4;
    const overTight = !triangle && V >= 3 && E > tight;
    if (overTight) found.push('too many edges for a graph without triangles');
    t.line(5)
      .say(
        triangle
          ? `There is a triangle, so the tighter bound for triangle-free graphs does not apply.`
          : `No triangle anywhere, so every face needs four edges and the limit drops to ` +
              `2V − 4 = ${String(tight)}. ${String(E)} ${overTight ? 'is more than that.' : 'is within that.'}`,
      )
      .highlightNode(overTight ? nodes : [], 'error');

    // ---- a subdivided edge is the same obstruction wearing more nodes -------------------------
    t.line(6)
      .say(
        `Now strip out anything a subdivision added: a node with exactly two neighbours is a ` +
          `point in the middle of an edge, and joining its neighbours up loses nothing.`,
      )
      .highlightNode([], 'error');
    t.line(6).phase('suppress');
    let suppressed = 0;
    let fresh = 0;
    for (;;) {
      const victim = nodes.find((id) => {
        const near = links.filter((l) => l.a === id || l.b === id);
        if (near.length !== 2) return false;
        const ends = near.map((l) => (l.a === id ? l.b : l.a));
        const [p, q] = ends;
        return p !== undefined && q !== undefined && p !== q && !joined(p, q);
      });
      if (victim === undefined) break;
      const near = links.filter((l) => l.a === victim || l.b === victim);
      const ends = near.map((l) => (l.a === victim ? l.b : l.a));
      const [p, q] = ends;
      if (p === undefined || q === undefined) break;
      const id = `x${String(fresh++)}`;
      t.line(6)
        .say(
          `${t.label(victim)} sits on the middle of the edge from ${t.label(p)} to ` +
            `${t.label(q)}. Take it out and join them directly.`,
        )
        .highlightNode([victim], 'swap');
      nodes = nodes.filter((n) => n !== victim);
      links = links.filter((l) => l.a !== victim && l.b !== victim);
      links.push({ id, a: p, b: q });
      t.removeNode(victim);
      t.addEdge(id, p, q);
      suppressed++;
    }
    if (suppressed === 0) {
      t.line(6)
        .say('No node has exactly two neighbours, so there is nothing to strip.')
        .highlightNode([], 'swap');
    }

    // ---- Kuratowski's two graphs, looked for directly -----------------------------------------
    const fives = combinations(nodes, 5);
    const ANIMATE = 24;
    t.line(7)
      .say(
        `Kuratowski: a graph is planar exactly when it holds no subdivision of K5 or K3,3. ` +
          `Look for the graphs themselves — ${plural(fives.length, 'set')} of five nodes to try.`,
      )
      .highlightNode([], 'swap');
    t.line(7).phase('find K5');
    let k5: string[] | null = null;
    let nearFive: { ids: string[]; score: number } = { ids: [], score: -1 };
    for (const five of fives) {
      let score = 0;
      for (let i = 0; i < five.length; i++) {
        for (let j = i + 1; j < five.length; j++) {
          const x = five[i];
          const y = five[j];
          if (x !== undefined && y !== undefined && joined(x, y)) score++;
        }
      }
      if (score > nearFive.score) nearFive = { ids: five, score };
      const all = score === 10;
      if (fives.length <= ANIMATE) {
        t.line(8)
          .say(
            `${five.map((id) => t.label(id)).join(', ')}: ` +
              (all ? 'every pair joined — that is a K5.' : 'some pair is not joined.'),
          )
          .highlightNode(five, all ? 'found' : 'compare');
      }
      if (all) {
        k5 = five;
        found.push('a K5');
        break;
      }
    }
    t.highlightNode([], 'compare');

    const pairs = splits(nodes);
    t.line(10)
      .say(
        `And K3,3: ${plural(pairs.length, 'way')} to split six of these nodes three against three.`,
      )
      .highlightNode(k5 ?? [], 'found');
    t.line(10).phase('find K3,3');
    let k33: [string[], string[]] | null = null;
    let nearSplit: { ids: string[]; score: number } = { ids: [], score: -1 };
    for (const [a, b] of pairs) {
      const score = a.reduce((sum, x) => sum + b.filter((y) => joined(x, y)).length, 0);
      if (score > nearSplit.score) nearSplit = { ids: [...a, ...b], score };
      const all = score === 9;
      if (pairs.length <= ANIMATE && k5 === null) {
        t.line(11)
          .say(
            `${a.map((id) => t.label(id)).join('')} against ${b.map((id) => t.label(id)).join('')}: ` +
              (all ? 'all nine joined — that is a K3,3.' : 'at least one pair is missing.'),
          )
          .highlightNode([...a, ...b], all ? 'found' : 'compare');
      }
      if (all) {
        k33 = [a, b];
        found.push('a K3,3');
        break;
      }
    }

    // ---- the near miss, when there is no obstruction to show -----------------------------------
    const nearest = nearSplit.score >= nearFive.score - 1 ? nearSplit : nearFive;
    const nearestOf = nearest === nearSplit ? 'K3,3' : 'K5';
    const nearestNeeded = nearest === nearSplit ? 9 : 10;
    if (k5 === null && k33 === null && nearest.ids.length > 0) {
      t.line(13)
        .say(
          `Neither is here. The closest this graph comes is ${nearest.ids
            .map((id) => t.label(id))
            .join(', ')}, which has ${String(nearest.score)} of the ` +
            `${String(nearestNeeded)} edges a ${nearestOf} needs.`,
        )
        .highlightNode(nearest.ids, 'compare');
    }

    // ---- the verdict, and what it is worth ----------------------------------------------------
    t.highlightNode([], 'compare');
    t.highlightNode([], 'error');
    const witness = k33 ? [...k33[0], ...k33[1]] : (k5 ?? nearest.ids);
    const witnessEdges = links
      .filter((l) => witness.includes(l.a) && witness.includes(l.b))
      .map((l) => l.id);
    t.line(13)
      .say(
        found.length > 0
          ? `Not planar: ${found.join(', and ')}. One obstruction is enough, and this ` +
              `graph gives ${plural(found.length, 'reason')}.`
          : `Nothing found. That is not a proof of planarity — this page looks for two graphs, ` +
              `where Kuratowski's theorem asks for subdivisions of them. ` +
              (TRUTH[input.example] ?? ''),
      )
      .highlightNode(witness, found.length > 0 ? 'error' : 'compare');
    t.line(13).phase('verdict');
    t.highlightEdge(witnessEdges, found.length > 0 ? 'error' : 'compare');
    if (found.length > 0 && TRUTH[input.example] !== undefined) {
      t.line(13)
        .say(TRUTH[input.example] ?? '')
        .note('truth');
    }
    t.auxiliary('counts', 'map', {
      nodes: V,
      edges: E,
      limit,
      // The bound that actually applied, when it is the tighter one: showing only 3V - 6 beside
      // a "not planar" verdict the graph reached under 2V - 4 reads as a contradiction.
      ...(triangle ? {} : { 'limit if no triangle': tight }),
      reasons: found.length,
    });
    return t.finish();
  },
});
