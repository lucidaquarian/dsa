import { plural } from '@/engine/describe';
import { defineAlgorithm } from '@/engine/registry';
import { GraphTracer } from '@/engine/tracer';
import {
  chainSpec,
  compressOf,
  findSchema,
  generateFindInput,
  queryOrder,
  predictedHops,
  type FindInput,
} from './amortizedInput';

const source = `find(x) {
  let hops = 0;
  let root = x;
  while (parent[root] !== root) {     // walk up, counting the hops
    root = parent[root];
    hops = hops + 1;
  }
  while (parent[x] !== root) {        // second walk: hang it all off the root
    const next = parent[x];
    parent[x] = root;                 // this is what makes the next find cheap
    x = next;
  }
  return { root, hops };
}
`;

export const amortizedUnionFind = defineAlgorithm({
  id: 'amortized-union-find',
  name: 'Why path compression pays for itself',
  category: 'complexity',
  structure: 'graph',
  complexity: {
    time: { best: 'O(1)', average: 'O(log n)', worst: 'O(n)' },
    space: 'O(n)',
  },
  tags: ['amortised', 'path-compression', 'disjoint-set', 'union-find'],
  source: { ts: source },
  inputSchema: findSchema,
  generateInput: (seed) => generateFindInput(seed),
  run(input: FindInput) {
    const n = Math.max(4, Math.min(12, Math.round(input.n)));
    const compress = compressOf(input);
    const t = GraphTracer.fromSpec(chainSpec(n));
    const id = (i: number) => `n${String(i)}`;
    // The worst shape a union-find can be in: every element hanging off the one below it, so a
    // find from the bottom has to walk the whole way. Union by rank would never build this, which
    // is the point — this is the state path compression has to be able to dig out of.
    const parent = Array.from({ length: n }, (_, i) => (i === 0 ? 0 : i - 1));
    // Which drawn edge currently sits above each element. It starts as the spec's chain edge and
    // becomes a fresh one the first time compression re-hangs that element on the root.
    const edgeOf = new Map(Array.from({ length: n - 1 }, (_, i) => [i + 1, `e${String(i)}`]));

    const queries = queryOrder(n);
    let totalHops = 0;
    let done = 0;

    const report = (hops: number) => {
      t.auxiliary('cost', 'map', {
        'this find': hops,
        'finds so far': done,
        'hops so far': totalHops,
        'average find': done === 0 ? 0 : Math.round((totalHops / done) * 100) / 100,
      });
    };

    t.line(3)
      .say(
        `${plural(n, 'element')} in the worst shape a disjoint set can be in: a chain, every ` +
          `element hanging off the one below it. A find from the bottom has to walk the whole ` +
          `way up. ${compress ? 'This run compresses the path afterwards.' : 'This run leaves the chain alone, so nothing ever gets cheaper.'}`,
      )
      .note(compress ? 'compression on' : 'compression off');
    report(0);

    for (const x of queries) {
      let hops = 0;
      let root = x;
      const walked: number[] = [x];
      // One find is one phase. The first pays for the chain and every find after it is cheap
      // because of that, so where the axis divides is the argument the page is making.
      t.line(2)
        .say(`find(${String(x)}): start at ${String(x)} and climb.`)
        .phase(`find(${String(x)})`);
      t.pointer('x', id(x));
      t.highlightNode([id(x)], 'active');
      while (parent[root] !== root) {
        root = parent[root] ?? root;
        hops++;
        walked.push(root);
        // Re-emitting the whole walk each step: a highlight replaces its group, so passing only
        // the newest node would rub out the trail behind it.
        t.line(5)
          .say(`Up to ${String(root)}. That is ${plural(hops, 'hop')} so far.`)
          .highlightNode(
            walked.map((i) => id(i)),
            'compare',
          );
      }
      t.line(4)
        .say(
          `${String(root)} is its own parent, so it is the root. This find cost ${plural(hops, 'hop')}.`,
        )
        .highlightNode([id(root)], 'found');
      totalHops += hops;
      done++;
      report(hops);

      if (compress) {
        let cur = x;
        while (parent[cur] !== root && cur !== root) {
          const next = parent[cur] ?? cur;
          parent[cur] = root;
          const drawn = edgeOf.get(cur);
          if (drawn !== undefined) t.removeEdge(drawn);
          const fresh = `c${String(cur)}`;
          edgeOf.set(cur, fresh);
          t.line(10)
            .say(
              `${String(cur)} now points straight at ${String(root)}. It will never be walked ` +
                `past again, and neither will anything that pointed through it.`,
            )
            .addEdge(fresh, id(cur), id(root));
          cur = next;
        }
      }
      t.highlightNode([], 'compare');
      t.highlightNode([], 'active');
    }

    t.pointer('x', null);
    t.highlightNode([], 'found');
    const flat = predictedHops(n, true);
    const deep = predictedHops(n, false);
    t.line(13)
      .say(
        compress
          ? `${plural(queries.length, 'find')} cost ${plural(totalHops, 'hop')} in total. The ` +
              `first one paid for the chain and flattened it on the way back down; every find ` +
              `after it cost one. Without compression the same queries cost ${String(deep)}. ` +
              `That is what amortised means here: one expensive call buys the cheapness of ` +
              `every call after it, so the average is small even though the worst single find ` +
              `is not.`
          : `${plural(queries.length, 'find')} cost ${plural(totalHops, 'hop')} in total, and ` +
              `the chain is exactly as deep as it started. Nothing was bought. With compression ` +
              `the same queries cost ${String(flat)}: the first find pays the same price, and ` +
              `then hands every later find a flat tree.`,
      )
      .highlightNode(
        Array.from({ length: n }, (_, i) => id(i)),
        'visited',
      );
    report(0);
    return t.finish();
  },
});
