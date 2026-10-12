import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { centroidDecomposition } from '@/algorithms/graphs/centroidDecomposition';
import { generateGraph } from '@/algorithms/graphs/generate';
import { heavyLightDecomposition } from '@/algorithms/graphs/heavyLight';
import { pruferCode } from '@/algorithms/graphs/pruferCode';
import { rerootingDp } from '@/algorithms/graphs/rerootingDp';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6];

interface Input {
  graph: GraphSpec;
}

type Page = AlgorithmMeta<'graph', Input>;

const tree = (seed: number, n: number): GraphSpec => generateGraph('tree', seed, n);

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const auxOf = (trace: Trace<'graph'>, name: string): unknown => last(trace).auxiliary[name]?.state;

/** Node labels, since the drawing and the auxiliary panel both speak in labels. */
const labelOf = (spec: GraphSpec): Map<string, string> =>
  new Map(spec.nodes.map((n) => [n.id, n.label ?? n.id]));

/** A meta value the page wrote next to a node, by label. */
function metaByLabel(snapshot: GraphSnapshot, key: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const node of Object.values(snapshot.nodes)) {
    const value = node.meta[key];
    if (value !== undefined) out.set(node.label, Number(value));
  }
  return out;
}

const edgeIdsOfStyle = (snapshot: GraphSnapshot, style: string): Set<string> => {
  const out = new Set<string>();
  for (const group of snapshot.edgeHighlights)
    if (group.style === style) for (const id of group.ids) out.add(id);
  return out;
};

// --- independent references, written from the definitions -----------------------------------

/** Undirected neighbour lists, keyed by label. Nothing here is imported from the pages. */
function refAdjacency(spec: GraphSpec): Map<string, string[]> {
  const label = labelOf(spec);
  const adj = new Map<string, string[]>(spec.nodes.map((n) => [n.label ?? n.id, []]));
  for (const e of spec.edges) {
    const a = label.get(e.from) ?? e.from;
    const b = label.get(e.to) ?? e.to;
    adj.get(a)?.push(b);
    adj.get(b)?.push(a);
  }
  return adj;
}

/** Hop counts from one node, breadth-first over the reference adjacency. */
function refDistances(spec: GraphSpec, from: string): Map<string, number> {
  const adj = refAdjacency(spec);
  const dist = new Map<string, number>([[from, 0]]);
  const queue = [from];
  for (const u of queue)
    for (const v of adj.get(u) ?? []) {
      if (dist.has(v)) continue;
      dist.set(v, (dist.get(u) ?? 0) + 1);
      queue.push(v);
    }
  return dist;
}

/** Sizes of the components of `within` once `removed` is taken out. */
function refComponentSizes(spec: GraphSpec, within: Set<string>, removed: Set<string>): number[] {
  const adj = refAdjacency(spec);
  const seen = new Set<string>(removed);
  const sizes: number[] = [];
  for (const start of within) {
    if (seen.has(start)) continue;
    seen.add(start);
    const queue = [start];
    for (const u of queue)
      for (const v of adj.get(u) ?? []) {
        if (!within.has(v) || seen.has(v)) continue;
        seen.add(v);
        queue.push(v);
      }
    sizes.push(queue.length);
  }
  return sizes;
}

/** Nodes reachable from `from` using only nodes in `allowed`. */
function refReachable(spec: GraphSpec, from: string, allowed: Set<string>): Set<string> {
  const adj = refAdjacency(spec);
  const seen = new Set([from]);
  const queue = [from];
  for (const u of queue)
    for (const v of adj.get(u) ?? []) {
      if (!allowed.has(v) || seen.has(v)) continue;
      seen.add(v);
      queue.push(v);
    }
  return seen;
}

/** Parent and subtree size of every node, rooted at the first node, computed here from scratch. */
function refRooted(spec: GraphSpec): { parent: Map<string, string>; size: Map<string, number> } {
  const adj = refAdjacency(spec);
  const root = spec.nodes[0]?.label ?? '';
  const parent = new Map<string, string>();
  const order = [root];
  const seen = new Set([root]);
  for (const u of order)
    for (const v of adj.get(u) ?? []) {
      if (seen.has(v)) continue;
      seen.add(v);
      parent.set(v, u);
      order.push(v);
    }
  const size = new Map<string, number>();
  for (const v of [...order].reverse()) {
    let total = 1;
    for (const c of adj.get(v) ?? []) if (parent.get(c) === v) total += size.get(c) ?? 0;
    size.set(v, total);
  }
  return { parent, size };
}

/** Edges as sorted label pairs, so two drawings of the same tree compare equal. */
function edgePairs(edges: { from: string; to: string }[], label: Map<string, string>): string[] {
  return edges
    .map((e) => [label.get(e.from) ?? e.from, label.get(e.to) ?? e.to].sort().join('-'))
    .sort();
}

// --- catalogue-wide invariants, replicated until the pages are registered ---------------------

const PLURALS = [
  'chains',
  'edges',
  'labels',
  'leaves',
  'levels',
  'nodes',
  'pieces',
  'rounds',
  'steps',
  'sweeps',
  'times',
  'values',
  'visits',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectPageInvariants(meta: Page, seeds: number[], sizes: number[]): void {
  for (const seed of seeds) {
    for (const n of sizes) {
      const input = { graph: tree(seed, n) };
      const trace = meta.run(input);
      expectValidLineReferences(meta, trace);
      expect(JSON.stringify(meta.run(input).events), `${meta.id} is deterministic`).toBe(
        JSON.stringify(trace.events),
      );
      for (const event of trace.events) {
        if (event.message === undefined) continue;
        expect(singularPlural.test(event.message), `${meta.id}: ${event.message}`).toBe(false);
        expect(event.message, meta.id).not.toMatch(/undefined|NaN/);
      }
      const ends = [trace.initial, last(trace)];
      for (const snapshot of ends) {
        const text = describeSnapshot('graph', snapshot);
        expect(text.length, meta.id).toBeGreaterThan(0);
        expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
        expect(text, meta.id).not.toMatch(/undefined|NaN/);
      }
      expect(
        describeSnapshot('graph', ends[1] ?? trace.initial),
        `${meta.id} seed ${seed} size ${n} says nothing new`,
      ).not.toBe(describeSnapshot('graph', ends[0] ?? trace.initial));
      // Meta labels sit beside a 16px node; anything longer runs into its neighbour.
      for (const snapshot of trace.snapshots)
        for (const node of Object.values(snapshot.nodes))
          for (const [key, value] of Object.entries(node.meta))
            expect(String(value).length, `${meta.id}: ${key}=${String(value)}`).toBeLessThanOrEqual(
              4,
            );
    }
  }
}

// --- rerooting DP ----------------------------------------------------------------------------

describe('Rerooting DP on trees', () => {
  it('gives every node the total a fresh breadth-first sweep from it gives', () => {
    for (const seed of SEEDS) {
      const spec = tree(seed, 11);
      const answers = metaByLabel(last(rerootingDp.run({ graph: spec })), 'a');
      expect(answers.size, `seed ${seed}: an answer per node`).toBe(spec.nodes.length);
      for (const node of spec.nodes) {
        const label = node.label ?? node.id;
        const want = [...refDistances(spec, label).values()].reduce((a, b) => a + b, 0);
        expect(answers.get(label), `seed ${seed}: ${label}`).toBe(want);
      }
    }
  });

  it('costs a fixed amount per node where the naive route costs n per node', () => {
    // The saving is the page's claim, so it is measured rather than described: the naive count
    // has to grow with n², the rerooted count with n. Both are read off the drawing.
    const perNode = new Set<number>();
    const naivePerNode = new Set<number>();
    for (const n of [6, 8, 10, 12, 14]) {
      const spec = tree(3, n);
      const cost = auxOf(rerootingDp.run({ graph: spec }), 'cost') as Record<string, number>;
      expect(cost.naive, `naive count for ${n} nodes`).toBe(n * n);
      perNode.add((cost.rerooted ?? 0) / n);
      naivePerNode.add((cost.naive ?? 0) / n);
    }
    expect(perNode.size, 'the rerooted cost per node is the same at every size').toBe(1);
    expect(naivePerNode.size, 'the naive cost per node is not').toBeGreaterThan(1);
  });

  it('shows a gathering pass over every node before it hands any answer down', () => {
    const spec = tree(2, 11);
    const trace = rerootingDp.run({ graph: spec });
    const gathered = trace.snapshots.findIndex(
      (s) => metaByLabel(s, 's').size === spec.nodes.length,
    );
    const firstAnswer = trace.snapshots.findIndex((s) => metaByLabel(s, 'a').size > 0);
    expect(gathered, 'a frame where every node carries a subtree size').toBeGreaterThanOrEqual(0);
    expect(firstAnswer, 'the second pass happens after the first').toBeGreaterThan(gathered);
    // And the working sizes are wiped, so the finished picture is answers alone.
    expect(metaByLabel(last(trace), 's').size).toBe(0);
  });

  it('keeps the catalogue invariants', () => {
    expectPageInvariants(rerootingDp, SEEDS, [4, 11]);
  });
});

// --- centroid decomposition -------------------------------------------------------------------

describe('Centroid decomposition', () => {
  /**
   * The level a node was removed at determines its piece: the piece is everything reachable
   * from it through nodes removed no earlier. That reconstruction is done here from the tree
   * and the levels alone, so the check below never asks the page what its own pieces were.
   */
  const piecesOf = (spec: GraphSpec, levels: Map<string, number>) => {
    const out: { centroid: string; piece: Set<string> }[] = [];
    for (const [label, level] of levels) {
      const allowed = new Set([...levels.keys()].filter((id) => (levels.get(id) ?? 0) >= level));
      out.push({ centroid: label, piece: refReachable(spec, label, allowed) });
    }
    return out;
  };

  it('removes a node whose every remaining piece is at most half the piece it came from', () => {
    for (const seed of SEEDS) {
      for (const n of [7, 11, 15]) {
        const spec = tree(seed, n);
        const levels = metaByLabel(last(centroidDecomposition.run({ graph: spec })), 'L');
        expect(levels.size, `seed ${seed}: every node is a centroid once`).toBe(n);
        for (const { centroid, piece } of piecesOf(spec, levels)) {
          const sizes = refComponentSizes(spec, piece, new Set([centroid]));
          const half = Math.floor(piece.size / 2);
          for (const size of sizes)
            expect(
              size,
              `seed ${seed}: cutting ${centroid} out of a piece of ${piece.size} left ${size}`,
            ).toBeLessThanOrEqual(half);
        }
      }
    }
  });

  it('needs no more levels than halving allows', () => {
    for (const seed of SEEDS) {
      for (const n of [7, 11, 15]) {
        const spec = tree(seed, n);
        const trace = centroidDecomposition.run({ graph: spec });
        const levels = metaByLabel(last(trace), 'L');
        const deepest = Math.max(...[...levels.values()]);
        const bound = Math.floor(Math.log2(n)) + 1;
        expect(deepest + 1, `seed ${seed}, ${n} nodes`).toBeLessThanOrEqual(bound);
        expect(deepest + 1).toBeLessThanOrEqual(Math.ceil(Math.log2(n)) + 1);
        const reported = auxOf(trace, 'depth') as Record<string, number>;
        expect(reported.depth, 'the depth on the panel is the depth on the drawing').toBe(
          deepest + 1,
        );
        expect(reported.bound).toBe(bound);
      }
    }
  });

  it('keeps the catalogue invariants', () => {
    expectPageInvariants(centroidDecomposition, SEEDS, [4, 11]);
  });
});

// --- heavy-light decomposition ------------------------------------------------------------------

describe('Heavy-light decomposition', () => {
  /** The heavy edges the page marked, as parent to child pairs by label. */
  const heavyPairs = (spec: GraphSpec, snapshot: GraphSnapshot): [string, string][] => {
    const label = labelOf(spec);
    const { parent } = refRooted(spec);
    const pairs: [string, string][] = [];
    for (const id of edgeIdsOfStyle(snapshot, 'active')) {
      const edge = snapshot.edges[id];
      if (edge === undefined) continue;
      const a = label.get(edge.from) ?? edge.from;
      const b = label.get(edge.to) ?? edge.to;
      pairs.push(parent.get(b) === a ? [a, b] : [b, a]);
    }
    return pairs;
  };

  it('marks a child that really does carry the largest subtree', () => {
    for (const seed of SEEDS) {
      const spec = tree(seed, 11);
      const { parent, size } = refRooted(spec);
      const snapshot = last(heavyLightDecomposition.run({ graph: spec }));
      for (const [up, down] of heavyPairs(spec, snapshot)) {
        expect(parent.get(down), `seed ${seed}: ${up}-${down} is a tree edge downwards`).toBe(up);
        const siblings = [...parent.entries()]
          .filter(([, p]) => p === up)
          .map(([child]) => size.get(child) ?? 0);
        expect(size.get(down), `seed ${seed}: ${down} under ${up}`).toBe(Math.max(...siblings));
      }
    }
  });

  it('puts every node on exactly one chain', () => {
    for (const seed of SEEDS) {
      const spec = tree(seed, 11);
      const snapshot = last(heavyLightDecomposition.run({ graph: spec }));
      const pairs = heavyPairs(spec, snapshot);
      // A chain is a run of heavy edges: at most one in and one out of any node.
      const outOf = new Map<string, number>();
      const into = new Map<string, number>();
      for (const [up, down] of pairs) {
        outOf.set(up, (outOf.get(up) ?? 0) + 1);
        into.set(down, (into.get(down) ?? 0) + 1);
      }
      for (const count of outOf.values()) expect(count, `seed ${seed}`).toBe(1);
      for (const count of into.values()) expect(count, `seed ${seed}`).toBe(1);
      // Chains partition the nodes: heads are the nodes with no heavy edge coming in.
      const labels = spec.nodes.map((n) => n.label ?? n.id);
      const heads = labels.filter((l) => !into.has(l));
      let covered = 0;
      for (const head of heads) {
        let at: string | undefined = head;
        while (at !== undefined) {
          covered += 1;
          at = pairs.find(([up]) => up === at)?.[1];
        }
      }
      expect(covered, `seed ${seed}: chains cover every node once`).toBe(labels.length);
      const chains = auxOf(heavyLightDecomposition.run({ graph: spec }), 'chains') as Record<
        string,
        number
      >;
      expect(chains.chains, `seed ${seed}: the panel counts the chains on the drawing`).toBe(
        heads.length,
      );
    }
  });

  it('never lets a root-to-node path cross more than log n light edges', () => {
    for (const seed of SEEDS) {
      for (const n of [5, 9, 11, 14]) {
        const spec = tree(seed, n);
        const snapshot = last(heavyLightDecomposition.run({ graph: spec }));
        const { parent } = refRooted(spec);
        const heavy = new Set(heavyPairs(spec, snapshot).map(([up, down]) => `${up}>${down}`));
        const root = spec.nodes[0]?.label ?? '';
        // Counted here by walking up to the root, not read from the page's own bookkeeping.
        const crossings = (from: string): number => {
          let count = 0;
          let at = from;
          while (at !== root) {
            const p = parent.get(at);
            if (p === undefined) break;
            if (!heavy.has(`${p}>${at}`)) count += 1;
            at = p;
          }
          return count;
        };
        const shown = metaByLabel(snapshot, 'l');
        const bound = Math.floor(Math.log2(n));
        for (const node of spec.nodes) {
          const label = node.label ?? node.id;
          expect(shown.get(label), `seed ${seed}: ${label} light count on the drawing`).toBe(
            crossings(label),
          );
          expect(crossings(label), `seed ${seed}, ${n} nodes: ${label}`).toBeLessThanOrEqual(bound);
        }
      }
    }
  });

  /**
   * The bound's reason, not the bound. The page used to credit it to the heavy child — "the
   * heavy child held at least half of what was below" — which the heavy child cannot promise:
   * it is only the largest of the children, so with three of them it can hold a third. That is
   * checked rather than argued, on the tree the page itself generates for seed 9, and the share
   * is computed here from the reference rooting. If the generator stops drawing a node with
   * three children this goes red, which is exactly when the sentence wants looking at again.
   */
  it('draws a node whose heavy child holds less than half of what is below', () => {
    const spec = heavyLightDecomposition.generateInput(9).graph;
    const { parent, size } = refRooted(spec);
    const childrenOf = new Map<string, string[]>();
    for (const [child, p] of parent) childrenOf.set(p, [...(childrenOf.get(p) ?? []), child]);
    let worst: { at: string; below: number; heavy: number } | null = null;
    for (const [v, kids] of childrenOf) {
      const below = (size.get(v) ?? 0) - 1;
      const heavy = Math.max(...kids.map((c) => size.get(c) ?? 0));
      if (worst === null || 2 * heavy - below < 2 * worst.heavy - worst.below)
        worst = { at: v, below, heavy };
    }
    const { at, below, heavy } = worst ?? { at: '', below: 0, heavy: 0 };
    expect(
      2 * heavy,
      `seed 9: the thinnest heavy child is ${at}'s, holding ${heavy} of the ${below} below it, ` +
        'so no node on the drawn tree refutes "the heavy child held at least half"',
    ).toBeLessThan(below);
  });

  it('keeps the light child no larger than the heavy one, and half of what is below', () => {
    // The reason the page gives now, over the light edges it actually draws: a light child is
    // not the one marked heavy, so it holds no more than that one — equality included, since a
    // tie leaves one of the two light — and the two sit in disjoint subtrees under the parent,
    // so twice the light child still fits in what is below it. Both halves are computed here.
    let lightEdges = 0;
    for (const seed of SEEDS) {
      for (const n of [5, 9, 11, 14]) {
        const spec = tree(seed, n);
        const snapshot = last(heavyLightDecomposition.run({ graph: spec }));
        const { parent, size } = refRooted(spec);
        const heavyChild = new Map(heavyPairs(spec, snapshot));
        for (const [child, p] of parent) {
          if (heavyChild.get(p) === child) continue;
          lightEdges += 1;
          const at = `seed ${seed}, ${n} nodes: ${p}–${child}`;
          const held = size.get(child) ?? 0;
          expect(
            held,
            `${at} is light but outweighs the heavy child beside it`,
          ).toBeLessThanOrEqual(size.get(heavyChild.get(p) ?? '') ?? 0);
          expect(2 * held, `${at} holds more than half of what is below ${p}`).toBeLessThanOrEqual(
            (size.get(p) ?? 0) - 1,
          );
        }
      }
    }
    // A path has none, so the sweep is counted in total rather than per tree.
    expect(lightEdges, 'the sweep drew no light edge, so it checked nothing').toBeGreaterThan(20);
  });

  /**
   * The same claim in prose, in the step narration and once more in the Learn tab. The bound is
   * ⌊log₂ n⌋ under either reason, so nothing the page computes moves when the reason is wrong
   * and only the wording can be held against a wording revert. Each is held to the light child
   * doing the work and to no claim that the heavy child holds at least half — the second is what
   * carries the explainer, whose older wording named the light child in its conclusion too.
   */
  it('credits the halving to the light child, not to a heavy child holding half', () => {
    const heavyHeldHalf = /heavy[^.]*\bat least half\b/;
    const narrations = heavyLightDecomposition
      .run(heavyLightDecomposition.generateInput(9))
      .events.map((event) => event.message ?? '')
      .filter((message) => message.includes('halves what is below'));
    expect(narrations.length, 'the narration no longer explains the halving').toBe(1);
    const narration = narrations[0] ?? '';
    expect(narration, 'the narration never says the light child is the halved one').toMatch(
      /light child/,
    );
    expect(narration, 'the narration has the heavy child holding at least half').not.toMatch(
      heavyHeldHalf,
    );
    const bound = (explainers['heavy-light-decomposition'] ?? '')
      .split(/\n{2,}/)
      .filter((paragraph) => paragraph.includes('Now the bound'));
    expect(bound.length, 'the explainer no longer states the bound').toBe(1);
    const paragraph = bound[0] ?? '';
    expect(paragraph, 'the explainer never says the light child is the halved one').toMatch(
      /light child/,
    );
    expect(paragraph, 'the explainer has the heavy child holding at least half').not.toMatch(
      heavyHeldHalf,
    );
  });

  it('keeps the light-edge bound on a spine built to punish a careless heavy child', () => {
    // Every spine node has a leaf listed before the rest of the spine, so taking the first child
    // as heavy leaves the whole spine light: the root path would cross five light edges where
    // log2(12) allows three. Random trees are too shallow to show this, so it is built here.
    const spine: [number, number][] = [];
    for (let i = 0; i + 2 < 12; i += 2) {
      spine.push([i, i + 1]);
      spine.push([i, i + 2]);
    }
    spine.push([10, 11]);
    const spec: GraphSpec = {
      directed: false,
      weighted: false,
      nodes: Array.from({ length: 12 }, (_, i) => ({
        id: `n${i}`,
        label: 'ABCDEFGHIJKL'[i] ?? '',
      })),
      edges: spine.map(([a, b]) => ({ from: `n${a}`, to: `n${b}` })),
    };
    const shown = metaByLabel(last(heavyLightDecomposition.run({ graph: spec })), 'l');
    expect(Math.max(...[...shown.values()]), 'deepest light-edge count').toBeLessThanOrEqual(
      Math.floor(Math.log2(12)),
    );
  });

  it('answers the path query with the length a plain breadth-first search gives', () => {
    for (const seed of SEEDS) {
      const spec = tree(seed, 11);
      const query = auxOf(heavyLightDecomposition.run({ graph: spec }), 'query') as Record<
        string,
        string | number
      >;
      const from = String(query.from);
      const to = String(query.to);
      expect(refDistances(spec, from).get(to), `seed ${seed}: ${from} to ${to}`).toBe(query.edges);
      expect(Number(query.chains), 'a query touches at least one chain').toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps the catalogue invariants', () => {
    expectPageInvariants(heavyLightDecomposition, SEEDS, [5, 11]);
  });
});

// --- Prüfer code --------------------------------------------------------------------------------

describe('Prüfer code', () => {
  const LABELS = 'ABCDEFGHIJ';

  type Predicate = (...args: unknown[]) => boolean;
  type Finder = (this: unknown[], keep: Predicate) => unknown;

  const specFrom = (n: number, pairs: [number, number][]): GraphSpec => ({
    directed: false,
    weighted: false,
    nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: LABELS[i] ?? `N${i}` })),
    edges: pairs.map(([a, b]) => ({ from: `n${a}`, to: `n${b}` })),
  });

  /**
   * Every labelled tree on n nodes, found by trying every set of n − 1 edges and keeping the
   * connected ones. Nothing about Prüfer codes goes into this, so the counts it produces are an
   * independent check on Cayley's formula as well as a source of test cases.
   */
  function allTrees(n: number): [number, number][][] {
    const all: [number, number][] = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) all.push([a, b]);
    const out: [number, number][][] = [];
    const choose = (from: number, picked: [number, number][]) => {
      if (picked.length === n - 1) {
        const seen = new Set([0]);
        const queue = [0];
        for (const u of queue)
          for (const [a, b] of picked) {
            const v = a === u ? b : b === u ? a : -1;
            if (v < 0 || seen.has(v)) continue;
            seen.add(v);
            queue.push(v);
          }
        if (seen.size === n) out.push([...picked]);
        return;
      }
      for (let i = from; i < all.length; i++) {
        const edge = all[i];
        if (edge === undefined) continue;
        picked.push(edge);
        choose(i + 1, picked);
        picked.pop();
      }
    };
    choose(0, []);
    return out;
  }

  const codeOf = (trace: Trace<'graph'>): string[] => {
    const raw = auxOf(trace, 'code');
    return Array.isArray(raw) ? raw.map((v) => String(v)) : [];
  };

  it('enumerates the labelled trees Cayley counts', () => {
    expect(allTrees(4).length, '4^2').toBe(16);
    expect(allTrees(5).length, '5^3').toBe(125);
  });

  it('round-trips every labelled tree on four and on five nodes', () => {
    for (const n of [4, 5]) {
      for (const pairs of allTrees(n)) {
        const spec = specFrom(n, pairs);
        const label = labelOf(spec);
        const trace = pruferCode.run({ graph: spec });
        const code = codeOf(trace);
        expect(code.length, `${n} nodes, ${pairs.join(' ')}`).toBe(n - 2);
        const rebuilt = edgePairs(Object.values(last(trace).edges), label);
        expect(rebuilt, `${n} nodes, ${pairs.join(' ')}`).toEqual(edgePairs(spec.edges, label));
      }
    }
  });

  it('lists every node exactly one time fewer than its degree', () => {
    // The fact the decoder runs on: without it there is no way to know which node is a leaf.
    for (const n of [4, 5]) {
      for (const pairs of allTrees(n)) {
        const spec = specFrom(n, pairs);
        const code = codeOf(pruferCode.run({ graph: spec }));
        const adj = refAdjacency(spec);
        for (const node of spec.nodes) {
          const label = node.label ?? node.id;
          const times = code.filter((v) => v === label).length;
          expect(times, `${pairs.join(' ')}: ${label}`).toBe((adj.get(label) ?? []).length - 1);
        }
      }
    }
  });

  it('round-trips random trees up to ten nodes', () => {
    for (let n = 4; n <= 10; n++) {
      for (const seed of SEEDS) {
        const spec = tree(seed, n);
        const label = labelOf(spec);
        const trace = pruferCode.run({ graph: spec });
        expect(codeOf(trace).length, `seed ${seed}, ${n} nodes`).toBe(n - 2);
        expect(edgePairs(Object.values(last(trace).edges), label), `seed ${seed}`).toEqual(
          edgePairs(spec.edges, label),
        );
      }
    }
  });

  it('takes the smallest leaf each time rather than any leaf', () => {
    // A path A–B–C–D–E strips from A upwards; taking the largest leaf would give E's neighbours.
    const path = specFrom(5, [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ]);
    expect(codeOf(pruferCode.run({ graph: path }))).toEqual(['B', 'C', 'D']);
    // A star centred on B: every leaf hangs off it, so the code is B repeated.
    const star = specFrom(5, [
      [1, 0],
      [1, 2],
      [1, 3],
      [1, 4],
    ]);
    expect(codeOf(pruferCode.run({ graph: star }))).toEqual(['B', 'B', 'B']);
  });

  /**
   * The header used to read O(V log V) for all three cases, which would need a heap or an ordered
   * set over the leaves. The page has neither: both the code it shows and the code it runs find
   * the smallest leaf by looking at every node, once in the encoder and again in the decoder. The
   * nodes examined are counted here rather than argued about, since a quoted growth rate nobody
   * measures drifts away from the code printed beside it.
   */
  it('quotes the cost of the scan it shows, not of a heap it has not got', () => {
    const { best, average, worst } = pruferCode.complexity.time;
    expect([best, average, worst]).toEqual(['O(V²)', 'O(V²)', 'O(V²)']);
    // The only leaf-hunting primitive the page has is Array.prototype.find, so wrapping it counts
    // the nodes examined. Doubling V multiplies a quadratic count by about four; V log V would
    // little more than double it, and that is the claim being ruled out.
    const scanned = (n: number): number => {
      // Taken through `unknown` because the overloads of `find` do not describe a wrapper of it.
      const real = Array.prototype.find as unknown as Finder;
      let examined = 0;
      Reflect.set(Array.prototype, 'find', function (this: unknown[], keep: Predicate): unknown {
        return real.call(this, (...args: unknown[]) => {
          examined += 1;
          return keep(...args);
        });
      });
      try {
        pruferCode.run({ graph: tree(3, n) });
      } finally {
        Reflect.set(Array.prototype, 'find', real);
      }
      return examined;
    };
    const sizes = [8, 16, 32, 64];
    const counts = sizes.map(scanned);
    for (let i = 1; i < counts.length; i++) {
      const ratio = (counts[i] ?? 0) / (counts[i - 1] ?? 1);
      expect(
        ratio,
        `${sizes[i - 1]} to ${sizes[i]} nodes multiplied the scan by ${ratio}`,
      ).toBeGreaterThan(3.2);
    }
    // The counterfactual, in the code the reader is shown: no ordered structure anywhere in it.
    expect(pruferCode.source.ts).not.toMatch(/heap|priority|sort/i);
  });

  it('keeps the catalogue invariants', () => {
    expectPageInvariants(pruferCode, SEEDS, [4, 9]);
  });
});
