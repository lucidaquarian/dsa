import { describe, expect, it } from 'vitest';
import { explainers } from '@content/index';
import { convexHullTrick } from '@/algorithms/dp/convexHullTrick';
import { digitDp } from '@/algorithms/dp/digitDp';
import { knuthOptimization } from '@/algorithms/dp/knuthOptimization';
import { treeDiameterDp } from '@/algorithms/dp/treeDiameterDp';
import { treeIndependentSet } from '@/algorithms/dp/treeIndependentSet';
import {
  digitShape,
  digitSum,
  generateDigit,
  referenceCount,
  type DigitInput,
} from '@/algorithms/dp/digitInput';
import {
  generateDiameterTree,
  generateMisTree,
  isIndependent,
  leafCount,
  referenceDepthBelow,
  referenceDiameter,
  referenceMis,
  referenceTakeSkip,
} from '@/algorithms/dp/treeDpInput';
import {
  generateHull,
  generateMerge,
  hullShape,
  mergePiles,
  referenceHull,
  referenceMerge,
  type HullInput,
  type MergeInput,
} from '@/algorithms/dp/optimisationInput';
import type { GraphSpec } from '@/engine/reducers/graph';
import type { CellRef, GraphSnapshot, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastGraph = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const aux = (
  state: { auxiliary: Record<string, { state: unknown }> },
  name: string,
): Record<string, unknown> => (state.auxiliary[name]?.state ?? {}) as Record<string, unknown>;
const gridGroup = (state: GridSnapshot, style: string): CellRef[] =>
  state.highlights.find((h) => h.style === style)?.cells ?? [];
const graphGroup = (state: GraphSnapshot, style: string): string[] =>
  state.highlights.find((h) => h.style === style)?.ids ?? [];

/* ------------------------------------------------------------------ digit DP */

describe('Digit DP', () => {
  it('counts what counting one number at a time counts', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateDigit(seed);
      const got = aux(lastGrid(digitDp.run(input)), 'result');
      expect(got.answer, `seed ${String(seed)}`).toBe(referenceCount(input.bound, input.maxSum));
    }
    // Stated from the arithmetic: 0..20 with digit sum at most 3 keeps 0,1,2,3,10,11,12,20 — 8.
    expect(referenceCount(20, 3)).toBe(8);
    expect(aux(lastGrid(digitDp.run({ bound: 20, maxSum: 3 })), 'result').answer).toBe(8);
  });

  it('ends with every cell of the last row holding a count found by brute force', () => {
    // The answer can be right while the table is wrong, and the table is what is drawn. Cell
    // [len][s] claims to hold how many numbers up to N have digit sum exactly s; each one is
    // checked against a scan over the numbers themselves.
    for (let seed = 0; seed < 8; seed++) {
      const input = generateDigit(seed);
      const { bound, maxSum, digits } = digitShape(input);
      const grid = lastGrid(digitDp.run(input));
      for (let s = 0; s <= maxSum; s++) {
        let want = 0;
        for (let x = 0; x <= bound; x++) if (digitSum(x) === s) want += 1;
        const cell = grid.cells[digits.length]?.[s] ?? 0;
        expect(Number(cell) || 0, `seed ${String(seed)} sum ${String(s)}`).toBe(want);
      }
    }
  });

  it('keeps the tight cell on N own prefix, and releases below the first digit', () => {
    // The tight flag is the technique. It has to sit on the digit sum of N's own prefix at every
    // row, and it has to let go — at a position other than the first, or the page is only showing
    // "numbers with fewer digits".
    for (let seed = 0; seed < 16; seed++) {
      const input = generateDigit(seed);
      const { bound, digits } = digitShape(input);
      const trace = digitDp.run(input);
      const rowsSeen = new Map<number, number>();
      for (const event of trace.events) {
        if (event.type !== 'pointer' || event.name !== 'tight' || event.cell === null) continue;
        rowsSeen.set(event.cell[0], event.cell[1]);
      }
      for (const [row, col] of rowsSeen) {
        const prefix = Number(String(bound).slice(0, row));
        expect(col, `seed ${String(seed)} row ${String(row)}`).toBe(
          row === 0 ? 0 : digitSum(prefix),
        );
      }
      expect(rowsSeen.get(digits.length), `seed ${String(seed)}: tight survives`).toBe(
        digitSum(bound),
      );
      // A release is a dependency drawn out of the tight cell; line 8 is the line that draws it.
      const releaseRows = new Set(
        trace.events
          .filter((e) => e.type === 'dependency' && e.line === 8)
          .map((e) => (e.type === 'dependency' ? e.target[0] : 0)),
      );
      expect(releaseRows.size, `seed ${String(seed)}: releases`).toBeGreaterThanOrEqual(2);
      expect(Math.max(...releaseRows), `seed ${String(seed)}: a late release`).toBeGreaterThan(1);
    }
  });

  it('always draws a bound the cap actually bites into', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input: DigitInput = generateDigit(seed);
      const got = aux(lastGrid(digitDp.run(input)), 'result');
      expect(Number(got.answer), `seed ${String(seed)}`).toBeGreaterThan(1);
      expect(Number(got.answer), `seed ${String(seed)}`).toBeLessThan(input.bound + 1);
      // Something was thrown away for passing the cap, which is the other half of the lesson.
      expect(Number(got.dropped), `seed ${String(seed)}`).toBeGreaterThan(0);
    }
  });

  it('fills a table far smaller than the range it counts', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateDigit(seed);
      const trace = digitDp.run(input);
      const cost = aux(lastGrid(trace), 'cost');
      // Every step of work writes one cell, and the first cell is the empty prefix rather than a
      // step, so the tally and the drawing check each other and neither can drift alone.
      const written = trace.events.filter((e) => e.type === 'setCell').length;
      expect(cost['table steps'], `seed ${String(seed)}`).toBe(written - 1);
      expect(cost.numbers, `seed ${String(seed)}`).toBe(input.bound + 1);
      // Each step writes one cell of a (d + 1) x (S + 1) table, so the work cannot exceed it.
      const cells = (String(input.bound).length + 1) * (input.maxSum + 1);
      expect(Number(cost['table steps']), `seed ${String(seed)}`).toBeLessThanOrEqual(cells);
      expect(Number(cost['table steps']) * 3, `seed ${String(seed)}`).toBeLessThan(input.bound);
    }
  });
});

/* ------------------------------------------------- maximum independent set */

const specOf = (input: unknown): GraphSpec => (input as { graph: GraphSpec }).graph;

describe('Maximum independent set on a tree', () => {
  it('picks as many nodes as trying every subset picks', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateMisTree(seed);
      const got = aux(lastGraph(treeIndependentSet.run(input)), 'result');
      expect(got.picked, `seed ${String(seed)}`).toBe(referenceMis(specOf(input)));
    }
  });

  it('reports a set that really is independent and really is that big', () => {
    // Over sixteen seeds rather than the usual handful: a reconstruction that forgets to bar a
    // chosen node's children only picks an adjacent pair on the tree shapes where it can, and
    // eight seeds were not enough to draw one.
    for (let seed = 0; seed < 16; seed++) {
      const input = generateMisTree(seed);
      const last = lastGraph(treeIndependentSet.run(input));
      const chosen = graphGroup(last, 'found');
      expect(isIndependent(specOf(input), chosen), `seed ${String(seed)}`).toBe(true);
      expect(chosen.length, `seed ${String(seed)}`).toBe(referenceMis(specOf(input)));
      expect(aux(last, 'result').picked).toBe(chosen.length);
      // Every node is either in the set or drawn as left out; none is silently unaccounted for.
      const dropped = graphGroup(last, 'muted');
      expect([...chosen, ...dropped].sort()).toEqual(
        specOf(input)
          .nodes.map((n) => n.id)
          .sort(),
      );
    }
  });

  it('carries the take and skip a subtree enumeration finds, at every node', () => {
    // The root's answer can be right while the numbers underneath are wrong, and those numbers
    // are what the page draws. Each is checked against enumerating that subtree's subsets.
    for (let seed = 0; seed < 6; seed++) {
      const input = generateMisTree(seed);
      const spec = specOf(input);
      const root = spec.nodes[0]?.id ?? '';
      const want = referenceTakeSkip(spec, root);
      const last = lastGraph(treeIndependentSet.run(input));
      for (const [id, pair] of want) {
        const meta = last.nodes[id]?.meta ?? {};
        expect(meta.t, `seed ${String(seed)} take of ${id}`).toBe(pair.take);
        expect(meta.s, `seed ${String(seed)} skip of ${id}`).toBe(pair.skip);
      }
    }
  });

  it('never draws a tree whose answer is just the leaves', () => {
    // A star's largest independent set is its leaves, and the recurrence never weighs anything.
    for (let seed = 0; seed < 16; seed++) {
      const spec = specOf(generateMisTree(seed));
      const size = referenceMis(spec);
      expect(size, `seed ${String(seed)}`).toBeGreaterThan(leafCount(spec));
      const last = lastGraph(treeIndependentSet.run(generateMisTree(seed)));
      const chosen = new Set(graphGroup(last, 'found'));
      const degree = new Map<string, number>();
      for (const e of spec.edges) {
        degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
        degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
      }
      const internal = [...chosen].filter((id) => (degree.get(id) ?? 0) > 1);
      expect(internal.length, `seed ${String(seed)}: an internal node is chosen`).toBeGreaterThan(
        0,
      );
    }
  });

  it('visits each node twice rather than enumerating subsets', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateMisTree(seed);
      const n = specOf(input).nodes.length;
      const got = aux(lastGraph(treeIndependentSet.run(input)), 'result');
      expect(got.visits, `seed ${String(seed)}`).toBe(2 * n);
      expect(got.subsets, `seed ${String(seed)}`).toBe(2 ** n);
    }
  });
});

/* ----------------------------------------------------------- tree diameter */

describe('Tree diameter by DP', () => {
  it('measures the diameter a search from every node measures', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateDiameterTree(seed);
      const got = aux(lastGraph(treeDiameterDp.run(input)), 'result');
      expect(got.diameter, `seed ${String(seed)}`).toBe(referenceDiameter(specOf(input)));
    }
  });

  it('carries the depth below each node that a search from that node measures', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input = generateDiameterTree(seed);
      const spec = specOf(input);
      const want = referenceDepthBelow(spec, spec.nodes[0]?.id ?? '');
      const last = lastGraph(treeDiameterDp.run(input));
      for (const [id, depth] of want)
        expect(last.nodes[id]?.meta.d, `seed ${String(seed)} depth of ${id}`).toBe(depth);
    }
  });

  it('draws a real path of exactly that many edges, with the summit inside it', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input = generateDiameterTree(seed);
      const spec = specOf(input);
      const last = lastGraph(treeDiameterDp.run(input));
      const diameter = Number(aux(last, 'result').diameter);
      const edges = last.edgeHighlights.find((h) => h.style === 'path')?.ids ?? [];
      expect(edges.length, `seed ${String(seed)}: path length`).toBe(diameter);
      // Degrees inside the drawn path: two ends of degree one, everything between of degree two.
      const degree = new Map<string, number>();
      for (const id of edges) {
        const edge = last.edges[id];
        if (!edge) continue;
        degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
        degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
      }
      expect(degree.size, `seed ${String(seed)}: path nodes`).toBe(diameter + 1);
      expect([...degree.values()].filter((d) => d === 1).length).toBe(2);
      expect([...degree.values()].every((d) => d <= 2)).toBe(true);
      // The whole point of the recurrence: the summit joins two branches, so it is not an end.
      const top = String(aux(last, 'result').top);
      const summit = spec.nodes.find((n) => (n.label ?? n.id) === top)?.id ?? '';
      expect(degree.get(summit), `seed ${String(seed)}: the summit joins two branches`).toBe(2);
    }
  });

  it('costs one visit per node against a sweep from every node', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateDiameterTree(seed);
      const n = specOf(input).nodes.length;
      const cost = aux(lastGraph(treeDiameterDp.run(input)), 'cost');
      expect(cost['one pass'], `seed ${String(seed)}`).toBe(n);
      expect(cost['every pair'], `seed ${String(seed)}`).toBe(n * n);
    }
  });

  it('rests the two-sweep contrast on what the pass leaves behind, not on weights', () => {
    // The closing sentence once claimed this recurrence "survives edge weights" where the
    // two-sweep trick does not. Two-sweep survives them: the lemma it rests on — the vertex
    // farthest from any start is an endpoint of some diameter — leans on the weights only
    // through a detour term d(y, m) >= 0, so non-negative lengths are enough, and the
    // substitution weighting asks of it is the one the recurrence makes too (down[c] + 1 becomes
    // down[c] + w). Computed here rather than argued, because generateDiameterTree only builds
    // unweighted trees and no seed reaches the case: a light three-edge tail against two heavy
    // edges, where weighting moves the longest path somewhere else entirely.
    const tree: [string, string, number][] = [
      ['3', '2', 1],
      ['2', '1', 1],
      ['1', '0', 1],
      ['0', '4', 9],
      ['0', '5', 9],
    ];
    const nodes = [...new Set(tree.flatMap(([a, b]) => [a, b]))].sort();
    const distances = (start: string, weighted: boolean): Map<string, number> => {
      const dist = new Map<string, number>([[start, 0]]);
      const queue = [start];
      for (const u of queue)
        for (const [a, b, w] of tree) {
          const v = a === u ? b : b === u ? a : null;
          if (v === null || dist.has(v)) continue;
          dist.set(v, (dist.get(u) ?? 0) + (weighted ? w : 1));
          queue.push(v);
        }
      return dist;
    };
    // Every vertex at the furthest distance, not one arbitrary winner, so the sweep below is
    // checked over every tie-break the first hop could take.
    const furthest = (start: string, weighted: boolean): { far: number; at: string[] } => {
      const dist = distances(start, weighted);
      const far = Math.max(...dist.values());
      return { far, at: [...dist].flatMap(([id, d]) => (d === far ? [id] : [])) };
    };
    const allPairs = (weighted: boolean): { far: number; pairs: Set<string> } => {
      let far = 0;
      let pairs = new Set<string>();
      for (const a of nodes)
        for (const [b, d] of distances(a, weighted)) {
          const pair = [a, b].sort().join(' – ');
          if (d > far) {
            far = d;
            pairs = new Set([pair]);
          } else if (d === far && d > 0) pairs.add(pair);
        }
      return { far, pairs };
    };
    const weighted = allPairs(true);
    const hops = allPairs(false);
    // Not a vacuous tree: the hop-count diameter runs down the tail while the weighted one
    // crosses the two heavy edges, so the two answers share no endpoints at all and a method
    // that needed unweighted input would be answering a different question here.
    expect(weighted.pairs.size, 'the weighted diameter').toBeGreaterThan(0);
    expect(
      [...hops.pairs].filter((p) => weighted.pairs.has(p)),
      'weighting moves the path',
    ).toEqual([]);
    // The claim the dropped half denied: two-sweep, run with accumulated weights, finds the
    // weighted diameter from every start and every tie-break.
    for (const start of nodes)
      for (const landed of furthest(start, true).at)
        expect(furthest(landed, true).far, `two-sweep from ${start} by way of ${landed}`).toBe(
          weighted.far,
        );
    // And the other half of "only the +1 changes": the page's own recurrence, with w in place
    // of the 1, rooted anywhere, agrees with the brute force as well.
    const recurrence = (root: string): number => {
      let best = 0;
      const below = (v: string, parent: string | null): number => {
        let first = 0;
        let second = 0;
        for (const [a, b, w] of tree) {
          const c = a === v ? b : b === v ? a : null;
          if (c === null || c === parent) continue;
          const branch = below(c, v) + w;
          if (branch > first) {
            second = first;
            first = branch;
          } else if (branch > second) second = branch;
        }
        best = Math.max(best, first + second);
        return first;
      };
      below(root, null);
      return best;
    };
    for (const root of nodes)
      expect(recurrence(root), `the recurrence rooted at ${root}`).toBe(weighted.far);
    // Nothing in the trace encodes a comparative claim about another algorithm, so the revert
    // itself can only be caught in the prose — narrowly, and standing beside the counterexample
    // above. The claim is "survives" and "weights" in one breath rather than any one phrasing of
    // it, and the sentences that stand now contain neither word.
    const saysWeightsBreakIt = (text: string): string[] =>
      text.split(/(?<=[.!?])\s+/).filter((s) => /surviv/i.test(s) && /weight/i.test(s));
    for (const seed of [1, 4, 9]) {
      const said = treeDiameterDp
        .run(generateDiameterTree(seed))
        .events.flatMap((e) => (typeof e.message === 'string' ? [e.message] : []));
      const closing = said[said.length - 1] ?? '';
      expect(closing, `tree-diameter-dp, seed ${String(seed)}: the two are compared`).toMatch(
        /two-sweep/,
      );
      expect(saysWeightsBreakIt(closing), `tree-diameter-dp, seed ${String(seed)}`).toEqual([]);
    }
    // The same claim lived twice in the explainer: "it does not survive much" under Intuition,
    // and a weighted tree listed under When to use as a reason to prefer this page.
    const explainer = explainers['tree-diameter-dp'] ?? '';
    expect(explainer, 'tree-diameter-dp: the explainer still compares the two').toMatch(
      /two-sweep/,
    );
    expect(saysWeightsBreakIt(explainer), 'tree-diameter-dp: the explainer').toEqual([]);
    expect(explainer, 'tree-diameter-dp: two-sweep "does not survive"').not.toMatch(
      /does not survive/i,
    );
    expect(explainer, 'tree-diameter-dp: weights as the reason to prefer the DP').not.toMatch(
      /when the tree is weighted/i,
    );
  });
});

/* ------------------------------------------------------ Knuth optimization */

describe('Knuth optimization', () => {
  it('costs what trying every split of every span costs', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateMerge(seed);
      const got = aux(lastGrid(knuthOptimization.run(input)), 'result');
      expect(got.cost, `seed ${String(seed)}`).toBe(referenceMerge(mergePiles(input)).cost);
    }
    // Stated from the arithmetic: piles 1, 2, 3 merge as (1+2) then 3+3 for 3 + 6 = 9, which
    // beats 1 + (2+3) at 5 + 6 = 11.
    expect(referenceMerge([1, 2, 3]).cost).toBe(9);
    expect(aux(lastGrid(knuthOptimization.run({ piles: [1, 2, 3, 4, 5] })), 'result').cost).toBe(
      referenceMerge([1, 2, 3, 4, 5]).cost,
    );
  });

  it('fills the whole table with the values the unbounded search fills it with', () => {
    for (let seed = 0; seed < 6; seed++) {
      const input: MergeInput = generateMerge(seed);
      const piles = mergePiles(input);
      const { dp } = referenceMerge(piles);
      const grid = lastGrid(knuthOptimization.run(input));
      for (let i = 0; i < piles.length; i++)
        for (let j = i; j < piles.length; j++)
          expect(grid.cells[i]?.[j], `seed ${String(seed)} [${String(i)}][${String(j)}]`).toBe(
            dp[i]?.[j] ?? 0,
          );
    }
  });

  it('tries exactly the splits the bracket leaves, and no more', () => {
    // The answers are identical with or without the bound, so the count is the only evidence the
    // bound did anything. Both numbers come from the full search's own optima, computed here,
    // never read back out of the page.
    for (let seed = 0; seed < 16; seed++) {
      const input = generateMerge(seed);
      const want = referenceMerge(mergePiles(input));
      const cost = aux(lastGrid(knuthOptimization.run(input)), 'cost');
      expect(cost.naive, `seed ${String(seed)}`).toBe(want.naiveSteps);
      expect(cost.knuth, `seed ${String(seed)}`).toBe(want.knuthSteps);
      expect(Number(cost.knuth), `seed ${String(seed)}`).toBeLessThan(Number(cost.naive));
    }
  });

  it('never draws an instance where the bracket saves nothing worth watching', () => {
    for (let seed = 0; seed < 16; seed++) {
      const cost = aux(lastGrid(knuthOptimization.run(generateMerge(seed))), 'cost');
      expect(Number(cost.naive) / Number(cost.knuth), `seed ${String(seed)}`).toBeGreaterThan(1.4);
    }
  });
});

/* ------------------------------------------------------ convex hull trick */

describe('Convex hull trick', () => {
  it('answers every query with the value the plain loop over every line finds', () => {
    for (let seed = 0; seed < 8; seed++) {
      const input = generateHull(seed);
      const shape = hullShape(input);
      const want = referenceHull(shape);
      const grid = lastGrid(convexHullTrick.run(input));
      // The teal cells are the line each query settled on; their values are the dp row.
      for (const [row, col] of gridGroup(grid, 'path')) {
        expect(grid.cells[row]?.[col], `seed ${String(seed)} query ${String(row + 1)}`).toBe(
          want.dp[row + 1] ?? 0,
        );
      }
      expect(aux(grid, 'result')['dp last'], `seed ${String(seed)}`).toBe(
        want.dp[shape.n - 1] ?? 0,
      );
    }
  });

  it('evaluates far fewer lines than the plain loop, and counts them honestly', () => {
    for (let seed = 0; seed < 16; seed++) {
      const input: HullInput = generateHull(seed);
      const shape = hullShape(input);
      const want = referenceHull(shape);
      const grid = lastGrid(convexHullTrick.run(input));
      const cost = aux(grid, 'cost');
      expect(cost.naive, `seed ${String(seed)}`).toBe(want.naiveSteps);
      // A filled cell is a line evaluated at a query, so the tally cannot claim less than the
      // drawing shows: the two are checked against each other.
      let drawn = 0;
      for (const row of grid.cells) for (const cell of row) if (cell !== null) drawn += 1;
      expect(cost.hull, `seed ${String(seed)}`).toBe(drawn);
      // Each query evaluates the line it starts on, and the pointer moves at most once per line
      // over the whole run, so three per query is a generous ceiling on an amortised O(1).
      expect(Number(cost.hull), `seed ${String(seed)}`).toBeLessThanOrEqual(3 * shape.n);
      expect(Number(cost.hull) * 2, `seed ${String(seed)}`).toBeLessThan(want.naiveSteps);
    }
  });

  it('names the triangle the plain loop fills, diagonal included', () => {
    // Two narrated steps measure the drawing against the plain loop by naming the region that
    // loop fills, so the region has to be the right one. Query x[i] may use the lines L0..L(i-1),
    // which is grid row i - 1, columns 0 up to and *including* i - 1 — the diagonal is work the
    // plain loop does, and calling the region "below the diagonal" loses one cell per row. The
    // loop's cells are enumerated here from the recurrence, never read off the page, and the page
    // fills diagonal cells of its own, which falsifies "strictly below" on the drawing alone.
    const cases: [string, HullInput][] = [
      ...[1, 4, 9].map((seed): [string, HullInput] => [`seed ${String(seed)}`, generateHull(seed)]),
      // A second grid size, so the pin is not an accident of the 11 x 11 the generator gives.
      ['the five-line fallback', { slopes: [5, 4, 3, 2, 1], points: [1, 2, 3, 4, 5] }],
    ];
    for (const [where, input] of cases) {
      const shape = hullShape(input);
      const trace = convexHullTrick.run(input);
      const grid = lastGrid(trace);
      const rows = grid.rows;
      // The plain loop's own cells, straight from the recurrence: query i tries lines 0..i-1.
      const touched = new Set<string>();
      let loopDiagonal = 0;
      for (let i = 1; i < shape.n; i++)
        for (let j = 0; j < i; j++) {
          touched.add(`${String(i - 1)},${String(j)}`);
          if (j === i - 1) loopDiagonal += 1;
        }
      const strictlyBelow = (rows * (rows - 1)) / 2;
      const onOrBelow = (rows * (rows + 1)) / 2;
      expect(touched.size, `${where}: the plain loop's cells`).toBe(onOrBelow);
      expect(touched.size, `${where}: the plain loop's cells`).not.toBe(strictlyBelow);
      expect(loopDiagonal, `${where}: cells the loop fills on the diagonal`).toBe(rows);
      // The tally the two sentences stand beside counts exactly that triangle.
      expect(referenceHull(shape).naiveSteps, `${where}: the reference loop's count`).toBe(
        onOrBelow,
      );
      expect(aux(grid, 'cost').naive, `${where}: the drawn count`).toBe(onOrBelow);
      // Both narrated steps make the claim, so every mention is checked, not just the first.
      const said = trace.events.flatMap((e) =>
        typeof e.message === 'string' && e.message.includes('diagonal') ? [e.message] : [],
      );
      expect(said.length, `${where}: the diagonal is mentioned`).toBeGreaterThan(0);
      for (const message of said) {
        expect(message, `${where}: ${message}`).toContain('on or below the diagonal');
        expect(
          (message.match(/below the diagonal/g) ?? []).length,
          `${where}: an unqualified "below the diagonal" in: ${message}`,
        ).toBe((message.match(/on or below the diagonal/g) ?? []).length);
      }
      // A filled diagonal cell is the page contradicting "strictly below" about its own picture.
      let filledDiagonal = 0;
      for (let r = 0; r < rows; r++) if ((grid.cells[r]?.[r] ?? null) !== null) filledDiagonal += 1;
      expect(filledDiagonal, `${where}: a filled diagonal cell`).toBeGreaterThan(0);
    }
  });

  it('only discards lines that are never the lowest at any query', () => {
    // Dropping a line that could still win would change answers; dropping too few would only
    // change the count. This checks the rule itself, from the definition of "lowest".
    for (let seed = 0; seed < 16; seed++) {
      const input = generateHull(seed);
      const shape = hullShape(input);
      const { dp } = referenceHull(shape);
      const grid = lastGrid(convexHullTrick.run(input));
      const value = (j: number, x: number) => (dp[j] ?? 0) + (shape.slopes[j] ?? 0) * x;
      const discarded = new Set(gridGroup(grid, 'muted').map(([, col]) => col));
      expect(discarded.size, `seed ${String(seed)}: something is discarded`).toBeGreaterThan(0);
      expect(Number(aux(grid, 'cost').popped)).toBe(discarded.size);
      for (const j of discarded)
        for (let i = 1; i < shape.n; i++) {
          const x = shape.points[i] ?? 0;
          const mine = value(j, x);
          const other = Math.min(
            ...Array.from({ length: shape.n - 1 }, (_, k) => k).map((k) =>
              k === j ? Number.POSITIVE_INFINITY : value(k, x),
            ),
          );
          expect(
            other <= mine,
            `seed ${String(seed)}: line ${String(j)} is never alone at the bottom`,
          ).toBe(true);
        }
    }
  });

  it('keeps exactly the lines that are the lowest somewhere, and discards the rest', () => {
    // Written from what "on the hull" means rather than from the crossing-point algebra the page
    // uses: line j survives only if some x exists where it is strictly below every other line.
    // A line that merely ties at a crossing is below nothing, and has to go.
    for (let seed = 0; seed < 16; seed++) {
      const input = generateHull(seed);
      const shape = hullShape(input);
      const { dp } = referenceHull(shape);
      const grid = lastGrid(convexHullTrick.run(input));
      const discarded = new Set(gridGroup(grid, 'muted').map(([, col]) => col));
      const count = shape.n - 1;
      for (let j = 0; j < count; j++) {
        // A line with a larger slope pins a lower bound on x, a smaller one an upper bound.
        let lo = Number.NEGATIVE_INFINITY;
        let hi = Number.POSITIVE_INFINITY;
        for (let k = 0; k < count; k++) {
          if (k === j) continue;
          const slope = (shape.slopes[k] ?? 0) - (shape.slopes[j] ?? 0);
          const cross = ((dp[j] ?? 0) - (dp[k] ?? 0)) / slope;
          if (slope > 0) lo = Math.max(lo, cross);
          else hi = Math.min(hi, cross);
        }
        // Every crossing is a ratio of small integers, so distinct ones are far apart in floats.
        const lowestSomewhere = lo < hi - 1e-9;
        expect(
          !discarded.has(j),
          `seed ${String(seed)}: line ${String(j)} kept=${String(!discarded.has(j))}`,
        ).toBe(lowestSomewhere);
      }
    }
  });

  it('never draws an instance where one line answers everything', () => {
    for (let seed = 0; seed < 16; seed++) {
      const grid = lastGrid(convexHullTrick.run(generateHull(seed)));
      const columns = new Set(gridGroup(grid, 'path').map(([, col]) => col));
      expect(columns.size, `seed ${String(seed)}: the pointer walks`).toBeGreaterThanOrEqual(3);
    }
  });
});

/* -------------------------------------------- lines, determinism, narration */

describe('lines, determinism and degenerate shapes', () => {
  it('is deterministic and refers only to real source lines', () => {
    const cases: [{ run: (input: never) => Trace; source: { ts: string } }, unknown[]][] = [];
    for (const seed of [0, 1, 2, 3, 4]) {
      cases.push([digitDp, [generateDigit(seed)]]);
      cases.push([treeIndependentSet, [generateMisTree(seed)]]);
      cases.push([treeDiameterDp, [generateDiameterTree(seed)]]);
      cases.push([knuthOptimization, [generateMerge(seed)]]);
      cases.push([convexHullTrick, [generateHull(seed)]]);
    }
    // Degenerate shapes, which is where a line reference usually goes wrong.
    cases.push([digitDp, [{ bound: 10, maxSum: 1 }]]);
    cases.push([digitDp, [{ bound: 999, maxSum: 1 }]]);
    cases.push([knuthOptimization, [{ piles: [3, 3, 3, 3, 3] }]]);
    cases.push([convexHullTrick, [{ slopes: [5, 4, 3, 2, 1], points: [1, 2, 3, 4, 5] }]]);
    for (const [meta, args] of cases) {
      const input = args[0] as never;
      const first = meta.run(input);
      expect(JSON.stringify(first.events)).toBe(JSON.stringify(meta.run(input).events));
      expectValidLineReferences(
        meta as unknown as Parameters<typeof expectValidLineReferences>[0],
        first,
      );
    }
  });
});
