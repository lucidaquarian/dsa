import { describe, expect, it } from 'vitest';
import { randomTree } from '@/algorithms/graphs/generate';
import { lcaBinaryLifting } from '@/algorithms/graphs/lcaBinaryLifting';
import { treeDiameter } from '@/algorithms/graphs/treeDiameter';
import { createGraphSnapshot, neighbors, nodeIds, type GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import { sourceLines } from '@/engine/registry';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot => trace.snapshots.at(-1) ?? trace.initial;

const result = (trace: Trace<'graph'>): Record<string, unknown> => {
  const state = last(trace).auxiliary.result?.state;
  return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
};

/** Hop counts from one node, by breadth-first search over plain structures. */
function distances(spec: GraphSpec, from: string): Map<string, number> {
  const snapshot = createGraphSnapshot({ ...spec, directed: false });
  const depth = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const u = queue.shift();
    if (u === undefined) break;
    for (const { to: v } of neighbors(snapshot, u)) {
      if (depth.has(v)) continue;
      depth.set(v, (depth.get(u) ?? 0) + 1);
      queue.push(v);
    }
  }
  return depth;
}

/** The eccentricity of every node, which settles the diameter, the radius and the centre. */
function eccentricities(spec: GraphSpec): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of nodeIds(createGraphSnapshot({ ...spec, directed: false })))
    out.set(id, Math.max(...distances(spec, id).values()));
  return out;
}

/**
 * The pair the page actually asked about, read off its own query panel. Recomputing it
 * here would mean copying its tie-breaking too; what has to be independent is the answer,
 * not the question.
 */
function askedPair(spec: GraphSpec, trace: Trace<'graph'>): [string, string] {
  const state = last(trace).auxiliary.query?.state;
  const shown =
    typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
  const byLabel = new Map(nodeIds(createGraphSnapshot(spec)).map((id) => [label(spec, id), id]));
  const idOf = (v: unknown) => byLabel.get(String(v).split(' ')[0] ?? '') ?? '';
  return [idOf(shown.a), idOf(shown.b)];
}

/** LCA by walking both nodes to the root, rooted at the first node as the page is. */
function refLca(spec: GraphSpec, a: string, b: string): string {
  const snapshot = createGraphSnapshot({ ...spec, directed: false });
  const ids = nodeIds(snapshot);
  const root = ids[0] ?? '';
  const parent = new Map<string, string>();
  const seen = new Set([root]);
  const queue = [root];
  while (queue.length > 0) {
    const u = queue.shift();
    if (u === undefined) break;
    for (const { to: v } of neighbors(snapshot, u)) {
      if (seen.has(v)) continue;
      seen.add(v);
      parent.set(v, u);
      queue.push(v);
    }
  }
  const chain = (x: string): string[] => {
    const out = [x];
    let at = x;
    while (parent.has(at)) {
      at = parent.get(at) ?? '';
      out.push(at);
    }
    return out;
  };
  const above = new Set(chain(b));
  return chain(a).find((x) => above.has(x)) ?? root;
}

const label = (spec: GraphSpec, id: string): string =>
  createGraphSnapshot(spec).nodes[id]?.label ?? id;

describe('Tree diameter and centre', () => {
  it('finds the same diameter as measuring every pair, across seeds and sizes', () => {
    for (let seed = 1; seed <= 6; seed++) {
      for (const n of [4, 7, 11]) {
        const spec = randomTree(seed, n);
        const trace = treeDiameter.run({ graph: spec });
        const ecc = [...eccentricities(spec).values()];
        expect(result(trace).diameter, `seed ${seed}/${n}`).toBe(Math.max(...ecc));
        expect(result(trace).radius, `seed ${seed}/${n} radius`).toBe(Math.min(...ecc));
      }
    }
  });

  it('reports a centre that really minimises the distance to the furthest node', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const spec = randomTree(seed, 11);
      const trace = treeDiameter.run({ graph: spec });
      const ecc = eccentricities(spec);
      const best = Math.min(...ecc.values());
      const named = String(result(trace).centre).split(' ').filter(Boolean);
      const bySpec = [...ecc]
        .filter(([, v]) => v === best)
        .map(([id]) => label(spec, id))
        .sort();
      expect([...named].sort(), `seed ${seed}`).toEqual(bySpec);
      expect(named.length, 'a tree has one centre or two').toBeLessThanOrEqual(2);
    }
  });

  it('reports a path whose ends really are that far apart', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const spec = randomTree(seed, 11);
      const trace = treeDiameter.run({ graph: spec });
      const shown = last(trace).auxiliary.diameter?.state;
      const path = Array.isArray(shown) ? shown.map((v) => String(v)) : [];
      const byLabel = new Map(
        nodeIds(createGraphSnapshot(spec)).map((id) => [label(spec, id), id]),
      );
      expect(path.length - 1, `seed ${seed}: path length`).toBe(Number(result(trace).diameter));
      const from = byLabel.get(path[0] ?? '') ?? '';
      const to = byLabel.get(path[path.length - 1] ?? '') ?? '';
      expect(distances(spec, from).get(to), `seed ${seed}: the ends`).toBe(path.length - 1);
    }
  });
});

describe('Lowest common ancestor (binary lifting)', () => {
  it('answers what walking both nodes to the root answers, across seeds and sizes', () => {
    for (let seed = 1; seed <= 6; seed++) {
      for (const n of [5, 8, 11, 14]) {
        const spec = randomTree(seed, n);
        const trace = lcaBinaryLifting.run({ graph: spec });
        const [a, b] = askedPair(spec, trace);
        expect(result(trace).lca, `seed ${seed}/${n}`).toBe(label(spec, refLca(spec, a, b)));
      }
    }
  });

  it('names an answer that is an ancestor of both, and the deepest such', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const spec = randomTree(seed, 12);
      const ids = nodeIds(createGraphSnapshot(spec));
      const trace = lcaBinaryLifting.run({ graph: spec });
      const [a, b] = askedPair(spec, trace);
      const answer = String(result(trace).lca);

      // on a tree the ancestor is the one node on both root-paths that is furthest from the root
      const fromRoot = distances(spec, ids[0] ?? '');
      const toA = distances(spec, a);
      const toB = distances(spec, b);
      const onBothPaths = ids.filter(
        (id) =>
          (fromRoot.get(id) ?? 0) + (toA.get(id) ?? 0) === (toA.get(ids[0] ?? '') ?? 0) &&
          (fromRoot.get(id) ?? 0) + (toB.get(id) ?? 0) === (toB.get(ids[0] ?? '') ?? 0),
      );
      const deepest = onBothPaths.reduce(
        (best, id) => ((fromRoot.get(id) ?? 0) > (fromRoot.get(best) ?? 0) ? id : best),
        onBothPaths[0] ?? '',
      );
      expect(answer, `seed ${seed}`).toBe(label(spec, deepest));
    }
  });
});

describe.each([
  ['Tree diameter', treeDiameter],
  ['LCA', lcaBinaryLifting],
])('%s', (_name, meta: AlgorithmMeta) => {
  it('is deterministic and references only real source lines', () => {
    const input = { graph: randomTree(7, 11) };
    expect(meta.run(input)).toEqual(meta.run(input));
    expectValidLineReferences(meta, meta.run(input));
  });
});

describe('what the pages leave on the canvas', () => {
  it('drops the diameter sweep distances, which were working state', () => {
    const snapshot = last(treeDiameter.run({ graph: randomTree(4, 10) }));
    for (const node of Object.values(snapshot.nodes))
      expect(node.meta.d ?? null, `${node.label} kept a sweep distance`).toBeNull();
  });

  it('keeps the LCA depths, which the explainer says are there to read', () => {
    const snapshot = last(lcaBinaryLifting.run({ graph: randomTree(4, 10) }));
    const shown = Object.values(snapshot.nodes).filter((n) => n.meta.depth !== undefined);
    expect(shown.length, 'every node should carry its depth').toBe(
      Object.keys(snapshot.nodes).length,
    );
  });
});

describe('the pair the LCA page asks about', () => {
  /**
   * The first and last node would have been the obvious choice, but the first node is the
   * root, so every answer would be the root and the algorithm's second half would never
   * run. This pins the page away from that.
   */
  it('usually lands below the root, so the second half of the search runs', () => {
    let belowRoot = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const spec = randomTree(seed, 11);
      const ids = nodeIds(createGraphSnapshot(spec));
      const trace = lcaBinaryLifting.run({ graph: spec });
      if (String(result(trace).lca) !== label(spec, ids[0] ?? '')) belowRoot++;
    }
    // an end of the longest path can be the root, so this is a tendency, not an invariant
    expect(belowRoot, 'the answer was the root on every seed').toBeGreaterThan(5);
  });
});

describe('the code shown beside tree diameter', () => {
  /**
   * The panel is the page's claim about what the animation runs, and here the listing was the
   * half that was wrong. `furthestFrom` is declared to take a `Node` and to return
   * `{ far, parent }`, but the first sweep bound that whole result object to a bare `a` and the
   * second sweep then passed `a` in as its start node: pasted into a file the listing would hand
   * an object to a parameter that wants a node, and `tree.neighbours(u)` would be called on
   * `{ far, parent }`. The run and the narration beside it were already right — "Now sweep out
   * from F itself" is narrated over `sweep(first.far, ...)`, the node — so what needs pinning is
   * the listing agreeing with them. Everything below is derived from the listing's own helper
   * declaration rather than written out as a literal shape, so a rename on one side only still
   * fails, and the lines are found by text so re-wrapping the listing cannot drift the pin.
   */
  const lines = sourceLines(treeDiameter.source.ts);
  const helperAt = lines.findIndex((l) => l.startsWith('function furthestFrom('));
  const helper = lines.slice(helperAt);

  /** The fields the helper's own `return` hands back, read off the listing rather than assumed. */
  const returned = helper.map((l) => /^\s*return \{([^}]*)\};\s*$/.exec(l)).find((m) => m !== null);
  const returnKeys = (returned?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  /**
   * Which returned field holds a node: the one the helper seeds from its own `Node` parameter.
   * Derived, so that the pin is about the sweep starting from a node and not about the word `far`.
   */
  const param = /^function furthestFrom\((\w+)/.exec(lines[helperAt] ?? '')?.[1] ?? '';
  const nodeKey =
    helper
      .map((l) => /^\s*let\s+(\w+)\s*=\s*(\w+);/.exec(l))
      .find((m) => m !== null && m[2] === param)?.[1] ?? '';

  /** `{ far: b, parent }` -> the key `far` bound to the name `b`, and `parent` bound to itself. */
  const destructured = (binding: string): Map<string, string> => {
    const out = new Map<string, string>();
    for (const part of binding.replace(/^\{/, '').replace(/\}$/, '').split(',')) {
      const [key, alias] = part.split(':').map((s) => s.trim());
      if (key !== undefined && key !== '') out.set(key, alias ?? key);
    }
    return out;
  };

  /** Every `const ... = furthestFrom(...)` the listing shows, in the order it shows them. */
  const sweeps = lines.flatMap((text, i) => {
    const call = /^\s*const\s+(.+?)\s*=\s*furthestFrom\(([^,)]*)/.exec(text);
    if (call === null) return [];
    return [{ line: i + 1, binding: call[1] ?? '', from: (call[2] ?? '').trim() }];
  });

  it('binds every sweep through the shape its own helper is declared to return', () => {
    expect(returnKeys.length, 'no `return { ... }` found inside furthestFrom').toBeGreaterThan(0);
    expect(returnKeys, 'the helper returns no field seeded from its node parameter').toContain(
      nodeKey,
    );
    expect(sweeps.length, 'a two-pass sweep should show two calls').toBe(2);
    for (const sweep of sweeps) {
      // binding the result object to a bare name is the defect: the signature wants a Node, so
      // the next line would then be handing `{ far, parent }` to `furthestFrom` and to `.get`
      expect(
        sweep.binding.startsWith('{'),
        `listing line ${sweep.line} binds the result to \`${sweep.binding}\` instead of destructuring it`,
      ).toBe(true);
      for (const key of destructured(sweep.binding).keys())
        expect(returnKeys, `listing line ${sweep.line} destructures \`${key}\``).toContain(key);
    }
  });

  it("starts the second sweep from the first sweep's node, which the step beside it names", () => {
    const earlier = sweeps.slice(0, -1);
    const second = sweeps.at(-1);
    const nodes = earlier.flatMap((s) => {
      const name = destructured(s.binding).get(nodeKey);
      return name === undefined ? [] : [name];
    });
    expect(nodes, 'no earlier sweep binds a node to start the second one from').not.toEqual([]);
    expect(
      nodes,
      `listing line ${String(second?.line)} sweeps from \`${String(second?.from)}\``,
    ).toContain(second?.from);

    // seeds 1, 4 and 9 all reach both sweeps; the second's step has to point at the second call
    for (const seed of [1, 4, 9]) {
      const spec = randomTree(seed, 10);
      const trace = treeDiameter.run({ graph: spec });
      const ecc = eccentricities(spec);
      const longest = Math.max(...ecc.values());
      const ends = [...ecc].filter(([, v]) => v === longest).map(([id]) => label(spec, id));
      const steps = trace.events.filter((e) => (e.message ?? '').startsWith('Now sweep out from'));
      expect(steps.length, `seed ${seed}: nothing narrates the second sweep`).toBeGreaterThan(0);
      for (const step of steps) {
        expect(step.line, `seed ${seed}: the second sweep's step`).toBe(second?.line);
        const from = /^Now sweep out from (.+?) itself\.$/.exec(step.message ?? '')?.[1] ?? '';
        // the theorem the page teaches: whatever is furthest from anywhere is an end of a longest
        // path, so the node the second sweep starts from must have the full eccentricity
        expect(ends, `seed ${seed}: ${from} is not an end of a longest path`).toContain(from);
      }
    }
  });
});
