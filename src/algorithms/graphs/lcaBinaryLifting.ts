import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import { generateGraphInput, graphSchema, type GraphInput } from './input';
import type { GraphTracer as Tracer } from '@/engine/tracer';

const source = `function build(tree: Tree, root: Node) {
  const up = new Map<Node, Node[]>(), depth = new Map([[root, 0]]);
  const order = [root];                             // parents are settled before children
  for (const u of order) {
    for (const v of tree.neighbours(u)) {
      if (depth.has(v)) continue;
      depth.set(v, depth.get(u) + 1);
      const jumps = [u];                            // one step up from v is u
      while (jumps[jumps.length - 1] !== root)
        jumps.push(up.get(jumps[jumps.length - 1])[jumps.length - 1]);
      up.set(v, jumps);                             // 2^k up is 2^(k-1) up, done twice
      order.push(v);
    }
  }
  return { up, depth };
}

function lca(a: Node, b: Node, up, depth) {
  if (depth.get(a) < depth.get(b)) [a, b] = [b, a];  // a is the deeper of the two
  let climb = depth.get(a) - depth.get(b);
  for (let k = 0; climb > 0; k++, climb >>= 1)
    if (climb & 1) a = up.get(a)[k];                // lift a by the set bits of the gap
  if (a === b) return a;                            // b was an ancestor of a all along
  for (let k = up.get(a).length - 1; k >= 0; k--)
    if (up.get(a)[k] !== up.get(b)[k]) { a = up.get(a)[k]; b = up.get(b)[k]; }
  return up.get(a)[0];                              // they stopped one short; the parent is it
}
`;

const OPTS = {
  kinds: ['tree'] as const,
  size: { min: 5, max: 14, default: 11 },
};

/** Furthest node from `from`, breadth-first. */
function furthest(t: Tracer, from: string): string {
  const seen = new Set([from]);
  const queue = [from];
  let far = from;
  while (queue.length > 0) {
    const u = queue.shift();
    if (u === undefined) break;
    far = u;
    for (const { to: v } of t.neighbors(u)) {
      if (seen.has(v)) continue;
      seen.add(v);
      queue.push(v);
    }
  }
  return far;
}

/**
 * The pair the page asks about: the two ends of the tree's longest path.
 *
 * The obvious choice — the first and last node, as the shortest-path pages use — is a trap
 * here, because the first node is also the root, so the answer would always be the root and
 * the second half of the algorithm would never run. Two ends of a diameter are as far apart
 * as the tree allows, so their ancestor is a genuine branch point.
 */
function askAbout(t: Tracer): [string, string] | null {
  const start = t.ids()[0];
  if (start === undefined || t.ids().length < 2) return null;
  const a = furthest(t, start);
  const b = furthest(t, a);
  return a === b ? null : [a, b];
}

export const lcaBinaryLifting = defineAlgorithm({
  id: 'lca-binary-lifting',
  name: 'Lowest common ancestor (binary lifting)',
  category: 'graph',
  structure: 'graph',
  complexity: {
    time: { best: 'O(V log V)', average: 'O(V log V)', worst: 'O(V log V)' },
    space: 'O(V log V)',
  },
  tags: ['tree', 'lca', 'ancestor', 'binary-lifting', 'preprocessing'],
  source: { ts: source },
  inputSchema: graphSchema({ kinds: [...OPTS.kinds], size: OPTS.size }),
  generateInput: (seed) => generateGraphInput(seed, { kinds: [...OPTS.kinds], size: OPTS.size }),
  run(input: GraphInput) {
    const t = GraphTracer.fromSpec({ ...input.graph, directed: false });
    const name = (id: string) => t.label(id);
    const root = t.ids()[0];
    const pair = askAbout(t);

    if (root === undefined || pair === null) {
      t.line(1).say('The tree has too few nodes to ask about a common ancestor.').note('empty');
      t.auxiliary('result', 'map', { answered: false });
      return t.finish();
    }
    let [a, b] = pair;

    // ---- preprocessing: depth, and the 2^k-th ancestor of every node ----
    const depth = new Map<string, number>([[root, 0]]);
    const up = new Map<string, string[]>();
    const order = [root];
    t.line(2)
      .say(
        `Root the tree at ${name(root)}. Each node then records not just its parent but its ` +
          'ancestor 2, 4, 8 steps up — every power of two — which is what lets a query skip ' +
          'the climb.',
      )
      .setNodeMeta(root, 'depth', 0);
    // The two phases: the tables are built once for the whole tree, and then a query reads them.
    // Which half of the run you are in is the thing worth knowing on this page.
    t.line(2)
      .say(
        'The tables come first and they do not depend on the question: the whole tree is walked ' +
          'once, and only then is a pair asked about.',
      )
      .phase('build');

    // `order` grows while it is walked, which is what settles parents before children
    for (const u of order) {
      for (const { to: v } of t.neighbors(u)) {
        if (depth.has(v)) continue;
        depth.set(v, (depth.get(u) ?? 0) + 1);
        const jumps = [u];
        while ((jumps[jumps.length - 1] ?? root) !== root) {
          const from = jumps[jumps.length - 1] ?? root;
          const next = (up.get(from) ?? [])[jumps.length - 1];
          if (next === undefined) break;
          jumps.push(next);
        }
        up.set(v, jumps);
        order.push(v);
        t.line(11)
          .say(
            `${name(v)} sits at depth ${String(depth.get(v) ?? 0)}. Its jumps go to ` +
              `${jumps.map((id) => name(id)).join(', ')}.`,
          )
          .setNodeMeta(v, 'depth', depth.get(v) ?? 0);
      }
    }

    // ---- the query ----
    t.line(18)
      .say(
        `Now the question: what is the lowest node that has both ${name(a)} and ${name(b)} below it?`,
      )
      .highlightNode([a, b], 'active');
    t.line(18)
      .say(
        'The tables are finished and nothing below adds to them. From here on the run only ' +
          'reads: every step is a jump already recorded above.',
      )
      .phase('query');
    t.auxiliary('query', 'map', {
      a: `${name(a)} (depth ${String(depth.get(a) ?? 0)})`,
      b: `${name(b)} (depth ${String(depth.get(b) ?? 0)})`,
    });

    if ((depth.get(a) ?? 0) < (depth.get(b) ?? 0)) [a, b] = [b, a];
    let climb = (depth.get(a) ?? 0) - (depth.get(b) ?? 0);
    if (climb > 0)
      t.line(20)
        .say(
          `${name(a)} is ${String(climb)} level${climb === 1 ? '' : 's'} deeper, so lift it that ` +
            `far first: ${String(climb)} in binary is ${climb.toString(2)}, so take the jumps ` +
            'those bits name.',
        )
        .pointer('a', a);

    for (let k = 0; climb > 0; k++, climb >>= 1) {
      if ((climb & 1) === 0) continue;
      const next = (up.get(a) ?? [])[k];
      if (next === undefined) break;
      a = next;
      t.line(22)
        .say(`Jump ${String(2 ** k)} up: ${name(a)}.`)
        .highlightNode([a, b], 'active');
      t.pointer('a', a);
    }

    if (a === b) {
      t.line(23)
        .say(`${name(a)} is where both now sit, so it was an ancestor of the other all along.`)
        .highlightNode([a], 'found');
      t.pointer('a', null);
      t.line(23).auxiliary('result', 'map', {
        answered: true,
        lca: name(a),
        depth: depth.get(a) ?? 0,
      });
      return t.finish();
    }

    t.line(24)
      .say(
        `Level now, but not together. Take the largest jump that still lands them on different ` +
          'nodes, and repeat with smaller ones: what is left is one step below the answer.',
      )
      .highlightNode([a, b], 'active');

    for (let k = (up.get(a) ?? []).length - 1; k >= 0; k--) {
      const nextA = (up.get(a) ?? [])[k];
      const nextB = (up.get(b) ?? [])[k];
      if (nextA === undefined || nextB === undefined || nextA === nextB) continue;
      a = nextA;
      b = nextB;
      t.line(25)
        .say(
          `A jump of ${String(2 ** k)} lands on ${name(a)} and ${name(b)}, still different, so ` +
            'take it: the answer is still above.',
        )
        .highlightNode([a, b], 'active');
    }

    const answer = (up.get(a) ?? [])[0] ?? root;
    t.pointer('a', null);
    t.line(26)
      .say(
        `${name(a)} and ${name(b)} now share a parent, and that is the lowest common ancestor: ` +
          `${name(answer)}.`,
      )
      .highlightNode([answer], 'found');
    t.line(26).auxiliary('result', 'map', {
      answered: true,
      lca: name(answer),
      depth: depth.get(answer) ?? 0,
    });
    return t.finish();
  },
});
