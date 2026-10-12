import { describe, expect, it } from 'vitest';
import {
  applyDelta,
  costMatrix,
  generateAssignment,
  minUncovered,
  minimumCover,
  type Cover,
} from '@/algorithms/graphs/assignmentInput';
import { generateGraph } from '@/algorithms/graphs/generate';
import { hungarian } from '@/algorithms/graphs/hungarian';
import {
  dfsTree,
  kruskalTree,
  specEdges,
  totalWeight,
  treePath,
} from '@/algorithms/graphs/mstExtra';
import {
  DEPTH_FIRST,
  KRUSKAL,
  mstVerification,
  type VerifyInput,
} from '@/algorithms/graphs/mstVerification';
import { planarityCheck } from '@/algorithms/graphs/planarityCheck';
import {
  CUBE,
  EXAMPLES,
  EXAMPLE_NAMES,
  K33,
  K5,
  PETERSEN,
  SUBDIVIDED,
} from '@/algorithms/graphs/planarityInput';
import { secondBestMst } from '@/algorithms/graphs/secondBestMst';
import { yensKShortest } from '@/algorithms/graphs/yensKShortest';
import { describeSnapshot } from '@/engine/describe';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { AlgorithmMeta } from '@/engine/registry';
import type { GraphSnapshot, TracedKind, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6];

const lastOf = <K extends TracedKind>(trace: Trace<K>): Trace<K>['initial'] =>
  trace.snapshots.at(-1) ?? trace.initial;

const numbers = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (typeof value !== 'object' || value === null) return out;
  for (const [k, v] of Object.entries(value)) if (typeof v === 'number') out[k] = v;
  return out;
};

// ---------------------------------------------------------------------------
// Catalogue-wide invariants, replicated because the engine suite only sees a
// page once it is registered, and these pages arrive with this file.
// ---------------------------------------------------------------------------

const PLURALS = [
  'adjustments',
  'cycles',
  'edges',
  'lines',
  'nodes',
  'paths',
  'reasons',
  'rebuilds',
  'sets',
  'ways',
  'zeros',
];
const singularPlural = new RegExp(`\\b1 (${PLURALS.join('|')})\\b`);

function expectPageInvariants(meta: AlgorithmMeta, seeds: number[]): void {
  for (const seed of seeds) {
    const input = meta.generateInput(seed);
    const trace = meta.run(input);
    expectValidLineReferences(meta, trace);
    expect(meta.run(input), `${meta.id} seed ${seed} is deterministic`).toEqual(trace);

    for (const event of trace.events) {
      const message = event.message;
      if (message === undefined) continue;
      expect(singularPlural.test(message), `${meta.id} seed ${seed}: ${message}`).toBe(false);
      expect(message, `${meta.id} seed ${seed}`).not.toMatch(/undefined|NaN|Infinity/);
    }

    for (const snapshot of [trace.initial, lastOf(trace)]) {
      const text = describeSnapshot(trace.structure, snapshot);
      expect(text.length, meta.id).toBeGreaterThan(0);
      expect(text.endsWith('.'), `${meta.id}: ${text}`).toBe(true);
      expect(text, meta.id).not.toMatch(/undefined|NaN/);
    }
    expect(
      describeSnapshot(trace.structure, lastOf(trace)),
      `${meta.id} seed ${seed} says the same thing at both ends`,
    ).not.toBe(describeSnapshot(trace.structure, trace.initial));

    if (trace.structure === 'graph') {
      for (const snapshot of [trace.initial, ...(trace as Trace<'graph'>).snapshots]) {
        for (const node of Object.values((snapshot as GraphSnapshot).nodes)) {
          for (const [key, value] of Object.entries(node.meta)) {
            expect(
              String(value).length,
              `${meta.id} meta ${node.label} ${key}=${String(value)}`,
            ).toBeLessThanOrEqual(4);
          }
        }
      }
    }
  }
}

describe.each([
  ['Hungarian algorithm', hungarian as AlgorithmMeta],
  ['Second-best spanning tree', secondBestMst as AlgorithmMeta],
  ['MST verification', mstVerification as AlgorithmMeta],
  ["Yen's k shortest paths", yensKShortest as AlgorithmMeta],
  ['Planarity check', planarityCheck as AlgorithmMeta],
])('%s', (_name, meta) => {
  it('references real lines, stays deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(meta, SEEDS);
  });
});

// ---------------------------------------------------------------------------
// Hungarian algorithm
// ---------------------------------------------------------------------------

/** The cheapest assignment by trying every ordering — the definition, not the method. */
function bestAssignment(cost: readonly (readonly number[])[]): number {
  const n = cost.length;
  const used = Array.from({ length: n }, () => false);
  let best = Number.POSITIVE_INFINITY;
  const go = (row: number, acc: number): void => {
    if (acc >= best) return;
    if (row === n) {
      best = acc;
      return;
    }
    for (let col = 0; col < n; col++) {
      if (used[col]) continue;
      used[col] = true;
      go(row + 1, acc + (cost[row]?.[col] ?? 0));
      used[col] = false;
    }
  };
  go(0, 0);
  return best;
}

/** The two reductions from the definition: the least in each row, then the least in each column. */
function afterReductions(cost: readonly (readonly number[])[]): number[][] {
  const a = cost.map((row) => [...row]);
  const n = a.length;
  for (const row of a) {
    const m = Math.min(...row);
    for (let j = 0; j < n; j++) row[j] = (row[j] ?? 0) - m;
  }
  for (let j = 0; j < n; j++) {
    const m = Math.min(...a.map((row) => row[j] ?? 0));
    for (const row of a) row[j] = (row[j] ?? 0) - m;
  }
  return a;
}

/** Every assignment there is: one cell per row, one per column, so all n! of them. */
function everyAssignment(n: number): number[][] {
  const out: number[][] = [];
  const used = Array.from({ length: n }, () => false);
  const pick: number[] = [];
  const go = (row: number): void => {
    if (row === n) {
      out.push([...pick]);
      return;
    }
    for (let col = 0; col < n; col++) {
      if (used[col]) continue;
      used[col] = true;
      pick.push(col);
      go(row + 1);
      pick.pop();
      used[col] = false;
    }
  };
  go(0);
  return out;
}

/** What one assignment pays on a matrix. */
const totalOf = (m: readonly (readonly number[])[], pick: readonly number[]): number =>
  pick.reduce((sum, col, row) => sum + (m[row]?.[col] ?? 0), 0);

/** The first δ step the page takes on a seed, recomputed here rather than read off the trace. */
function firstAdjustment(seed: number): {
  before: number[][];
  after: number[][];
  cover: Cover;
  d: number;
} {
  const after = afterReductions(costMatrix(generateAssignment(seed)));
  const cover = minimumCover(after);
  const d = minUncovered(after, cover.rows, cover.cols);
  const before = after.map((row) => [...row]);
  applyDelta(after, cover.rows, cover.cols, d);
  return { before, after, cover, d };
}

/** Seeds measured to reach the δ step at round 0 — every seed reaches it, these are just read. */
const DELTA_SEEDS = [1, 4, 9];

describe('Hungarian algorithm', () => {
  it('picks an assignment as cheap as the best of every ordering', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const input = hungarian.generateInput(seed);
      const cost = costMatrix(input);
      const last = lastOf(hungarian.run(input));
      expect(last.path.length, `seed ${seed} assigns every worker`).toBe(cost.length);
      expect(new Set(last.path.map(([, c]) => c)).size, `seed ${seed} uses each job once`).toBe(
        cost.length,
      );
      const total = last.path.reduce((sum, [r, c]) => sum + (cost[r]?.[c] ?? 0), 0);
      expect(total, `seed ${seed}`).toBe(bestAssignment(cost));
      expect(numbers(last.auxiliary.result?.state).total, `seed ${seed} reports it`).toBe(total);
    }
  });

  it('leaves a zero in every row and every column before it starts covering', () => {
    // The whole point of the second reduction. Skipping it still reaches the right answer, just
    // more slowly, so nothing about the assignment itself would notice.
    for (const seed of SEEDS) {
      const trace = hungarian.run(hungarian.generateInput(seed));
      const firstCover = trace.events.findIndex((e) => e.line === 13);
      expect(firstCover, `seed ${seed} reaches the covering step`).toBeGreaterThan(0);
      const reduced = trace.snapshots[firstCover - 1];
      expect(reduced, `seed ${seed}`).toBeDefined();
      const cells = reduced?.cells ?? [];
      for (let i = 0; i < cells.length; i++) {
        expect(cells[i]?.includes(0), `seed ${seed} row ${i}`).toBe(true);
        expect(
          cells.some((row) => row[i] === 0),
          `seed ${seed} column ${i}`,
        ).toBe(true);
      }
    }
  });

  it('reaches the adjustment step on the input it generates', () => {
    for (let seed = 0; seed <= 7; seed++) {
      const trace = hungarian.run(generateAssignment(seed));
      const rounds = numbers(lastOf(trace).auxiliary.result?.state).rounds ?? 0;
      expect(rounds, `seed ${seed} adjusts at least once`).toBeGreaterThanOrEqual(1);
      expect(rounds, `seed ${seed} does not thrash`).toBeLessThanOrEqual(5);
    }
  });

  it('adjusts by δ off every uncovered row and δ back onto every covered column', () => {
    // The step itself only touches uncovered and twice-covered cells, so inside one row the cells
    // move by different amounts — a row that meets a covered and an uncovered column keeps no
    // relative cost. What does hold, cell for cell, is the row/column reading of the same step.
    for (const seed of DELTA_SEEDS) {
      const { before, after, cover, d } = firstAdjustment(seed);
      const n = after.length;
      expect(
        cover.rows.size + cover.cols.size,
        `seed ${seed} still has lines to spare`,
      ).toBeLessThan(n);
      expect(d, `seed ${seed} has something to subtract`).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          expect(after[i]?.[j], `seed ${seed} cell ${i},${j}`).toBe(
            (before[i]?.[j] ?? 0) - (cover.rows.has(i) ? 0 : d) + (cover.cols.has(j) ? d : 0),
          );
        }
      }
    }
  });

  it('shifts every one of the n! totals by one constant, so the cheapest ones are unchanged', () => {
    // The reason the step is allowed at all, and the reason the page gives: an assignment takes
    // one cell per row and per column, so it pays δ for each uncovered row and gets δ back for
    // each covered column, whichever assignment it is.
    for (const seed of DELTA_SEEDS) {
      const { before, after, cover, d } = firstAdjustment(seed);
      const n = after.length;
      const all = everyAssignment(n);
      let orderings = 1;
      for (let k = 2; k <= n; k++) orderings *= k;
      expect(all.length, `seed ${seed} enumerates n! assignments`).toBe(orderings);
      const shifts = new Set(all.map((pick) => totalOf(after, pick) - totalOf(before, pick)));
      expect([...shifts], `seed ${seed} moves every total alike`).toEqual([
        cover.cols.size * d - (n - cover.rows.size) * d,
      ]);
      const cheapest = (m: readonly (readonly number[])[]): string[] => {
        const best = Math.min(...all.map((pick) => totalOf(m, pick)));
        return all.filter((pick) => totalOf(m, pick) === best).map((pick) => pick.join(','));
      };
      expect(cheapest(after), `seed ${seed} keeps the same best assignments`).toEqual(
        cheapest(before),
      );
    }
  });

  it('says that, and not that every row and column keeps its relative costs', () => {
    // The two tests above are what the sentence on line 18 has to claim. The old one claimed the
    // relative costs survive, which is false the first time the step runs — and self-defeating,
    // since then no cell could become a new zero.
    for (const seed of DELTA_SEEDS) {
      const { d } = firstAdjustment(seed);
      const said = hungarian
        .run(generateAssignment(seed))
        .events.filter((e) => e.line === 18 && e.message !== undefined);
      expect(said.length, `seed ${seed} narrates the adjustment`).toBeGreaterThanOrEqual(1);
      const first = said[0]?.message ?? '';
      expect(first, `seed ${seed} uses the δ it measured`).toContain(
        `Take ${String(d)} off every uncovered cell`,
      );
      expect(first, `seed ${seed} reads the same step off by rows`).toContain(
        `taking ${String(d)} off every uncovered row`,
      );
      for (const event of said) {
        const message = event.message ?? '';
        expect(message, `seed ${seed}`).toMatch(/off every uncovered row/);
        expect(message, `seed ${seed}`).toMatch(/back to every covered column/);
        expect(message, `seed ${seed}`).not.toMatch(/keeps its relative costs|differences? intact/);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Second-best spanning tree and verification
// ---------------------------------------------------------------------------

/** Every spanning tree of a small graph, by trying every edge subset of the right size. */
function allSpanningTrees(spec: GraphSpec): { ids: string[]; weight: number }[] {
  const edges = specEdges(spec);
  const n = spec.nodes.length;
  const out: { ids: string[]; weight: number }[] = [];
  const pick: number[] = [];
  const spans = (chosen: readonly number[]): boolean => {
    const parent = new Map(spec.nodes.map((x) => [x.id, x.id]));
    const find = (a: string): string => {
      let root = a;
      while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
      return root;
    };
    for (const i of chosen) {
      const e = edges[i];
      if (!e) return false;
      const ra = find(e.from);
      const rb = find(e.to);
      if (ra === rb) return false;
      parent.set(ra, rb);
    }
    return new Set(spec.nodes.map((x) => find(x.id))).size === 1;
  };
  const go = (at: number): void => {
    if (pick.length === n - 1) {
      if (spans(pick)) {
        out.push({
          ids: pick.map((i) => edges[i]?.id ?? ''),
          weight: pick.reduce((sum, i) => sum + (edges[i]?.weight ?? 0), 0),
        });
      }
      return;
    }
    if (at >= edges.length || edges.length - at < n - 1 - pick.length) return;
    pick.push(at);
    go(at + 1);
    pick.pop();
    go(at + 1);
  };
  go(0);
  return out;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

const undirected = (input: { graph: GraphSpec }): GraphSpec => ({
  ...input.graph,
  weighted: true,
  directed: false,
});

describe('Second-best spanning tree', () => {
  it('matches the cheapest spanning tree that is not the minimum one', () => {
    for (const seed of SEEDS) {
      const input = secondBestMst.generateInput(seed);
      const spec = undirected(input);
      const aux = numbers(lastOf(secondBestMst.run(input)).auxiliary.weights?.state);
      const mst = kruskalTree(spec);
      const others = allSpanningTrees(spec).filter((tree) => !sameSet(tree.ids, mst));
      expect(aux.best, `seed ${seed} minimum`).toBe(totalWeight(spec, mst));
      expect(aux.second, `seed ${seed} second best`).toBe(
        Math.min(...others.map((tree) => tree.weight)),
      );
    }
  });

  it('never generates a graph with only one swap to consider', () => {
    // The page loads at a random seed, so every seed has to reach the interesting case. A cycle
    // graph leaves exactly one edge out and makes "try each of the edges left out" a formality,
    // which is why that generator kind is not offered here.
    for (let seed = 0; seed <= 15; seed++) {
      const aux = numbers(
        lastOf(secondBestMst.run(secondBestMst.generateInput(seed))).auxiliary.weights?.state,
      );
      expect(aux.cycles, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('walks one cycle per left-out edge rather than rebuilding once per tree edge', () => {
    for (const seed of SEEDS) {
      const input = secondBestMst.generateInput(seed);
      const spec = undirected(input);
      const aux = numbers(lastOf(secondBestMst.run(input)).auxiliary.weights?.state);
      const v = spec.nodes.length;
      const e = spec.edges.length;
      expect(aux.cycles, `seed ${seed}`).toBe(e - v + 1);
      expect(aux.rebuilds, `seed ${seed}`).toBe(v - 1);
    }
  });
});

describe('MST verification', () => {
  it('finds a witness exactly when the tree is not minimum', () => {
    for (const seed of SEEDS) {
      const base = mstVerification.generateInput(seed);
      for (const which of [DEPTH_FIRST, KRUSKAL]) {
        const input: VerifyInput = { ...base, tree: which };
        const spec = undirected(input);
        const tree = which === KRUSKAL ? kruskalTree(spec) : dfsTree(spec);
        const aux = numbers(lastOf(mstVerification.run(input)).auxiliary.check?.state);
        const minimum = totalWeight(spec, tree) === totalWeight(spec, kruskalTree(spec));
        expect(aux.weight, `seed ${seed} ${which}`).toBe(totalWeight(spec, tree));
        expect((aux.witnesses ?? -1) === 0, `seed ${seed} ${which} verdict`).toBe(minimum);
        expect(aux.cycles, `seed ${seed} ${which}`).toBe(spec.edges.length - spec.nodes.length + 1);
      }
    }
  });

  it('generates a depth-first tree that is worth checking', () => {
    // A verifier whose default input passes shows the one thing it does not need to exist for.
    // On a cycle graph the depth-first tree is already minimum about one seed in four, which is
    // why that generator kind is not offered here either.
    for (let seed = 0; seed <= 15; seed++) {
      const input: VerifyInput = { ...mstVerification.generateInput(seed), tree: DEPTH_FIRST };
      const aux = numbers(lastOf(mstVerification.run(input)).auxiliary.check?.state);
      expect(aux.witnesses, `seed ${seed} finds a counterexample`).toBeGreaterThanOrEqual(1);
    }
  });

  it('does not call a tie a failure', () => {
    // A left-out edge weighing exactly what the heaviest edge on its cycle weighs leaves the
    // tree minimum. Comparing with <= instead of < reports it as a counterexample.
    const spec: GraphSpec = {
      directed: false,
      weighted: true,
      nodes: [
        { id: 'a', label: 'A', pos: { x: 0.2, y: 0.2 } },
        { id: 'b', label: 'B', pos: { x: 0.8, y: 0.2 } },
        { id: 'c', label: 'C', pos: { x: 0.5, y: 0.8 } },
      ],
      edges: [
        { from: 'a', to: 'b', weight: 3 },
        { from: 'b', to: 'c', weight: 5 },
        { from: 'a', to: 'c', weight: 5 },
      ],
    };
    const aux = numbers(
      lastOf(mstVerification.run({ graph: spec, tree: KRUSKAL })).auxiliary.check?.state,
    );
    expect(aux.witnesses).toBe(0);
  });

  it('names the heaviest tree edge on the cycle rather than crowning it the cycle maximum', () => {
    // The cycle a left-out edge closes is its tree path plus the edge itself, so when the check
    // passes — the left-out edge being the heavier of the two — it is that edge, not the tree
    // edge the page points at, that is heaviest on the cycle. Calling the tree edge the cycle's
    // heaviest contradicts the weights quoted in the same breath, and hides the cycle property:
    // a left-out edge may stay out precisely because it is a heaviest edge of its own cycle.
    const edgeText = (spec: GraphSpec, id: string): string => {
      const e = spec.edges[Number(id.slice(1))];
      const labelOf = (node: string): string =>
        spec.nodes.find((n) => n.id === node)?.label ?? node;
      return e === undefined
        ? id
        : `${labelOf(e.from)}–${labelOf(e.to)} (${String(e.weight ?? 1)})`;
    };
    const said = (input: VerifyInput): string[] =>
      mstVerification
        .run(input)
        .events.flatMap((e) => (e.message === undefined ? [] : [e.message]));

    // The audited case: C–F (7) closes the cycle C – D – F, whose tree edges top out at D–F (3).
    expect(said({ ...mstVerification.generateInput(1), tree: KRUSKAL })).toContain(
      'The heaviest tree edge on that cycle is D–F (3), no dearer than C–F (7), which therefore ' +
        'is itself a heaviest edge of the cycle. Nothing to gain by swapping it in.',
    );

    for (const seed of SEEDS) {
      const base = mstVerification.generateInput(seed);
      for (const which of [DEPTH_FIRST, KRUSKAL]) {
        const input: VerifyInput = { ...base, tree: which };
        const spec = undirected(input);
        const tree = which === KRUSKAL ? kruskalTree(spec) : dfsTree(spec);
        const inTree = new Set(tree);
        const messages = said(input);
        for (const f of specEdges(spec).filter((e) => !inTree.has(e.id))) {
          const path = treePath(spec, tree, f.from, f.to);
          if (!path) continue;
          const where = `seed ${seed} ${which} ${edgeText(spec, f.id)}`;
          const verdict = messages.find((m) => m.includes(`dearer than ${edgeText(spec, f.id)}`));
          expect(verdict, where).toBeDefined();
          expect(verdict ?? '', where).toContain(
            `The heaviest tree edge on that cycle is ${edgeText(spec, path.heaviest.id)}`,
          );
        }
        expect(messages.join('\n'), `seed ${seed} ${which}`).not.toMatch(/cycle's heaviest edge/);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Yen's k shortest paths
// ---------------------------------------------------------------------------

/** The cost of every loopless path from s to t, cheapest first. Exhaustive, by definition. */
function everySimplePath(spec: GraphSpec, from: string, to: string): number[] {
  const edges = specEdges(spec);
  const both = [...edges, ...edges.map((e) => ({ ...e, from: e.to, to: e.from }))];
  const costs: number[] = [];
  const seen = new Set<string>([from]);
  const go = (at: string, acc: number): void => {
    if (at === to) {
      costs.push(acc);
      return;
    }
    for (const e of both) {
      if (e.from !== at || seen.has(e.to)) continue;
      seen.add(e.to);
      go(e.to, acc + e.weight);
      seen.delete(e.to);
    }
  };
  go(from, 0);
  return costs.sort((a, b) => a - b);
}

describe("Yen's k shortest paths", () => {
  it('returns the k cheapest loopless paths', () => {
    for (const seed of SEEDS) {
      const input = yensKShortest.generateInput(seed);
      const spec = undirected(input);
      const aux = lastOf(yensKShortest.run(input)).auxiliary.paths?.state;
      const reported = Object.values(typeof aux === 'object' && aux !== null ? aux : {}).map((v) =>
        Number(String(v).split('= ')[1]),
      );
      const from = spec.nodes[0]?.id ?? '';
      const to = spec.nodes[spec.nodes.length - 1]?.id ?? '';
      const want = everySimplePath(spec, from, to).slice(0, input.k);
      expect(reported, `seed ${seed}`).toEqual(want);
    }
  });

  it('finds as many paths as it was asked for on the inputs it generates', () => {
    for (let seed = 0; seed <= 15; seed++) {
      const input = yensKShortest.generateInput(seed);
      const aux = lastOf(yensKShortest.run(input)).auxiliary.paths?.state;
      const count = Object.keys(typeof aux === 'object' && aux !== null ? aux : {}).length;
      expect(count, `seed ${seed}`).toBe(input.k);
    }
  });

  it('holds across graph sizes when asked for more paths than the default', () => {
    // The default of three paths on a seven-node graph does not reach far enough down the list
    // to need the ban on the root path's own nodes: dropping it leaves every default answer
    // correct. Asking for five, on smaller and larger graphs, does reach it.
    for (let n = 5; n <= 9; n++) {
      for (let seed = 1; seed <= 12; seed++) {
        const graph = generateGraph('connected', seed, n, { weighted: true });
        const spec = undirected({ graph });
        const aux = lastOf(yensKShortest.run({ graph, k: 5 })).auxiliary.paths?.state;
        const reported = Object.values(typeof aux === 'object' && aux !== null ? aux : {}).map(
          (v) => Number(String(v).split('= ')[1]),
        );
        const from = spec.nodes[0]?.id ?? '';
        const to = spec.nodes[spec.nodes.length - 1]?.id ?? '';
        expect(reported, `n ${n} seed ${seed}`).toEqual(
          everySimplePath(spec, from, to).slice(0, 5),
        );
      }
    }
  });

  it('reports paths that exist, are loopless, and cost what it says', () => {
    // Not banning the root path's nodes gives cheaper paths that revisit a node. Every value
    // would still look plausible; only walking the path itself catches it.
    for (const seed of SEEDS) {
      const input = yensKShortest.generateInput(seed);
      const spec = undirected(input);
      const weights = new Map(specEdges(spec).map((e) => [`${e.from}|${e.to}`, e.weight]));
      const aux = lastOf(yensKShortest.run(input)).auxiliary.paths?.state;
      const labels = new Map(spec.nodes.map((n) => [n.label, n.id]));
      for (const value of Object.values(typeof aux === 'object' && aux !== null ? aux : {})) {
        const [route, cost] = String(value).split(' = ');
        const ids = (route ?? '').split(' → ').map((label) => labels.get(label) ?? '');
        expect(new Set(ids).size, `seed ${seed} ${String(route)} is loopless`).toBe(ids.length);
        let walked = 0;
        for (let i = 0; i + 1 < ids.length; i++) {
          const a = ids[i] ?? '';
          const b = ids[i + 1] ?? '';
          const w = weights.get(`${a}|${b}`) ?? weights.get(`${b}|${a}`);
          expect(w, `seed ${seed}: no edge ${a}–${b}`).toBeDefined();
          walked += w ?? 0;
        }
        expect(walked, `seed ${seed} ${String(route)}`).toBe(Number(cost));
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Planarity
// ---------------------------------------------------------------------------

/**
 * The suppression step worked out again from what it means: while some node has exactly two
 * distinct neighbours that are not already joined, drop it and join them up. The K3,3 search runs
 * on whatever is left, so the split count below has to be measured against this graph and not
 * against the one on screen.
 */
function suppressed(spec: GraphSpec): string[] {
  let nodes = spec.nodes.map((n) => n.id);
  let edges: [string, string][] = spec.edges.map((e) => [e.from, e.to]);
  const near = (id: string): string[] =>
    edges.flatMap(([a, b]) => {
      if (a === id) return [b];
      if (b === id) return [a];
      return [];
    });
  const joined = (x: string, y: string): boolean =>
    edges.some(([a, b]) => (a === x && b === y) || (a === y && b === x));
  for (;;) {
    const victim = nodes.find((id) => {
      const ends = near(id);
      const [p, q] = ends;
      return ends.length === 2 && p !== undefined && q !== undefined && p !== q && !joined(p, q);
    });
    if (victim === undefined) return nodes;
    const [p = '', q = ''] = near(victim);
    nodes = nodes.filter((id) => id !== victim);
    edges = [...edges.filter(([a, b]) => a !== victim && b !== victim), [p, q]];
  }
}

/** n choose k, to cross-check the brute force below against the closed form 10·C(V, 6). */
function choose(n: number, k: number): number {
  if (k > n) return 0;
  let out = 1;
  for (let i = 0; i < k; i++) out = (out * (n - i)) / (i + 1);
  return out;
}

/**
 * Every way to split six of these nodes three against three, by brute force over bitmasks: six
 * members, then each three-subset of those six that holds the lowest of them, which is what keeps
 * a split and its mirror image from both being counted.
 */
function splitWays(ids: readonly string[]): number {
  const n = ids.length;
  const bits = (mask: number): number[] =>
    Array.from({ length: n }, (_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
  let ways = 0;
  for (let six = 0; six < 1 << n; six++) {
    const members = bits(six);
    if (members.length !== 6) continue;
    const lowest = members[0] ?? 0;
    for (let side = 0; side < 1 << n; side++) {
      if ((side & six) !== side) continue;
      const half = bits(side);
      if (half.length === 3 && half.includes(lowest)) ways++;
    }
  }
  return ways;
}

describe('Planarity check', () => {
  const verdict = (example: string): { reasons: number; text: string } => {
    const trace = planarityCheck.run({ example });
    const said = trace.events.filter((e) => e.message !== undefined).at(-1)?.message ?? '';
    return {
      reasons: numbers(lastOf(trace).auxiliary.counts?.state).reasons ?? -1,
      text: said,
    };
  };

  it('rejects K5 and K3,3, which are the two graphs the theorem names', () => {
    expect(verdict(K5).reasons, 'K5 has 10 edges against a limit of 9').toBeGreaterThan(0);
    expect(verdict(K33).reasons, 'K3,3 has 9 edges against a triangle-free limit of 8').toBe(2);
  });

  it('needs the suppression step to catch a subdivision', () => {
    // Seven nodes and ten edges: 3V - 6 is 15 and the triangle-free bound is exactly 10, so
    // neither count rejects it. Only smoothing the extra node away exposes the K3,3.
    const trace = planarityCheck.run({ example: SUBDIVIDED });
    const counts = numbers(lastOf(trace).auxiliary.counts?.state);
    expect(counts.nodes).toBe(7);
    expect(counts.edges).toBe(10);
    expect(counts.reasons, 'exactly one reason, and it is the subgraph search').toBe(1);
    expect(
      trace.events.some((e) => e.type === 'removeNode'),
      'a degree-two node is suppressed',
    ).toBe(true);
  });

  it('says plainly that finding nothing proves nothing', () => {
    for (const example of [CUBE, PETERSEN]) {
      const { reasons, text } = verdict(example);
      expect(reasons, `${example} passes the tests`).toBe(0);
      expect(text, `${example} does not claim planarity`).toMatch(/not a proof of planarity/);
    }
    expect(verdict(PETERSEN).text, 'and names the graph it gets wrong').toMatch(/is not planar/);
    expect(verdict(CUBE).text, 'and says when the answer happens to be yes').toMatch(/is planar/);
  });

  it('tries every three-against-three split of six, not only those holding the lowest node', () => {
    // The listing promises `for (const [a, b] of splits(h.nodes))`, and the count this sentence
    // prints is the only place that promise is visible on the page. Choosing the first side out of
    // all the nodes instead of out of a chosen six leaves C(V−1,2)·C(V−3,3) splits in place of
    // 10·C(V,6), and skips every six that leaves the graph's lowest node out — so a K3,3 avoiding
    // that node is never looked at, and the closing line about looking for the two graphs
    // themselves stops being true. Only the examples with more than six nodes after suppression
    // can show the difference, which is why this runs over all five.
    for (const example of EXAMPLE_NAMES) {
      const spec = EXAMPLES[example];
      expect(spec, `${example} is a known example`).toBeDefined();
      const h = suppressed(spec ?? { directed: false, weighted: false, nodes: [], edges: [] });
      const ways = splitWays(h);
      expect(ways, `${example}: brute force agrees with 10·C(V, 6)`).toBe(10 * choose(h.length, 6));
      const said = planarityCheck
        .run({ example })
        .events.flatMap((e) => (e.message === undefined ? [] : [e.message]))
        .filter((m) => m.startsWith('And K3,3:'));
      expect(said.length, `${example} says how many splits it will try, once`).toBe(1);
      const count =
        /^And K3,3: (\d+) ways? to split six of these nodes three against three\.$/.exec(
          said[0] ?? '',
        );
      expect(count, `${example}: ${said[0] ?? ''}`).not.toBeNull();
      expect(Number(count?.[1]), `${example} counts every split`).toBe(ways);
    }
  });
});
