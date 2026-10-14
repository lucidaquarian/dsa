import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { climbingStairs } from '@/algorithms/dp/climbingStairs';
import { coinChangeMin } from '@/algorithms/dp/coinChangeMin';
import { coinChangeWays } from '@/algorithms/dp/coinChangeWays';
import { fibMemo } from '@/algorithms/dp/fibMemo';
import { fibRecursive } from '@/algorithms/dp/fibRecursive';
import { fibSpaceOptimized } from '@/algorithms/dp/fibSpaceOptimized';
import { fibTabulation } from '@/algorithms/dp/fibTabulation';
import { houseRobber } from '@/algorithms/dp/houseRobber';
import { dpAlgorithms } from '@/algorithms/dp';
import { cleanCoins } from '@/algorithms/dp/input';
import { lisPatience } from '@/algorithms/dp/lisPatience';
import { lisQuadratic } from '@/algorithms/dp/lisQuadratic';
import type { AlgorithmMeta } from '@/engine/registry';
import type { CompositeSnapshot, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastComposite = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const result = (s: { auxiliary: Record<string, { state: unknown }> }) =>
  s.auxiliary.result?.state as Record<string, number | number[]>;

function refFib(n: number): number {
  let a = 0;
  let b = 1;
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
}

function refRob(h: number[]): number {
  let skip = 0;
  let take = 0;
  for (const v of h) [skip, take] = [Math.max(skip, take), skip + v];
  return Math.max(skip, take);
}

function refWays(coins: number[], amount: number): number {
  const ways = Array.from({ length: amount + 1 }, () => 0);
  ways[0] = 1;
  for (const c of coins)
    for (let a = c; a <= amount; a++) ways[a] = (ways[a] ?? 0) + (ways[a - c] ?? 0);
  return ways[amount] ?? 0;
}

function refMinCoins(coins: number[], amount: number): number {
  const best = Array.from({ length: amount + 1 }, () => Infinity);
  best[0] = 0;
  for (let a = 1; a <= amount; a++)
    for (const c of coins)
      if (c <= a) best[a] = Math.min(best[a] ?? Infinity, (best[a - c] ?? Infinity) + 1);
  return best[amount] === Infinity ? -1 : (best[amount] ?? -1);
}

function refLis(a: number[]): number {
  const len = a.map(() => 1);
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < i; j++)
      if ((a[j] ?? 0) < (a[i] ?? 0)) len[i] = Math.max(len[i] ?? 1, (len[j] ?? 1) + 1);
  return Math.max(0, ...len);
}

const isIncreasing = (xs: number[]) => xs.every((x, i) => i === 0 || (xs[i - 1] ?? 0) < x);

/** Every subsequence of `values` in the order given, as a subsequence check. */
function isSubsequence(sub: number[], values: number[]): boolean {
  let k = 0;
  for (const v of values) if (k < sub.length && sub[k] === v) k++;
  return k === sub.length;
}

const values = fc.array(fc.integer({ min: 1, max: 30 }), { minLength: 1, maxLength: 12 });
const coinsAndAmount = fc
  .tuple(
    fc.uniqueArray(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 4 }),
    fc.integer({ min: 1, max: 20 }),
  )
  .map(([coins, amount]) => ({ coins, amount }));

describe('Fibonacci', () => {
  it('all four variants agree with a reference and the recursive ones count calls', () => {
    for (let n = 0; n <= 7; n++) {
      const naive = result(lastComposite(fibRecursive.run({ n })));
      expect(naive.fib).toBe(refFib(n));
      expect(naive.calls).toBe(n <= 1 ? 1 : 2 * refFib(n + 1) - 1);
      const memo = result(lastComposite(fibMemo.run({ n })));
      expect(memo.fib).toBe(refFib(n));
      expect(memo.calls).toBe(n <= 1 ? 1 : 2 * n - 1);
    }
    for (let n = 0; n <= 20; n++) {
      expect(result(lastGrid(fibTabulation.run({ n }))).fib).toBe(refFib(n));
      expect(result(lastGrid(fibSpaceOptimized.run({ n }))).fib).toBe(refFib(n));
      expect(result(lastGrid(climbingStairs.run({ n }))).ways).toBe(refFib(n + 1));
    }
    const s = lastGrid(fibTabulation.run({ n: 10 }));
    expect(s.cells[0]).toEqual(Array.from({ length: 11 }, (_, i) => refFib(i)));
  });

  /**
   * The header used to read best O(2ⁿ), average O(φⁿ), worst O(2ⁿ) — an average that beats the
   * best, which cannot happen. The call count is fixed by n (the test above pins it at exactly
   * 2·F(n+1) − 1), so all three cases are the same case, and that count is Θ(φⁿ).
   */
  it('quotes one growth rate for all three cases, because there is only one', () => {
    const { best, average, worst } = fibRecursive.complexity.time;
    expect([best, average, worst]).toEqual(['O(φⁿ)', 'O(φⁿ)', 'O(φⁿ)']);
    // And the quoted rate is the one the page's own call count follows: three more levels
    // multiply the calls by about φ³ ≈ 4.2, not by 2³ = 8.
    //
    // Measured at 4 and 7 rather than 7 and 14. The field declares n up to 7 and `run` now
    // honours that bound, because trusting `input.n` is how a page handed an input with no n at
    // all recursed on NaN until the engine stopped it. The ratio converges quickly enough for
    // three levels to show it, and the test above pins the count exactly at every n in range.
    const calls = (n: number): number =>
      Number(result(lastComposite(fibRecursive.run({ n }))).calls ?? 0);
    expect(calls(4)).toBe(2 * refFib(5) - 1);
    expect(calls(7)).toBe(2 * refFib(8) - 1);
    const ratio = calls(7) / calls(4);
    expect(ratio).toBeGreaterThan(Math.pow(1.618, 3) * 0.9);
    expect(ratio).toBeLessThan(Math.pow(1.618, 3) * 1.1);
  });

  it('the memo tree records a hit for every subproblem above the leaves exactly once', () => {
    const s = lastComposite(fibMemo.run({ n: 8 }));
    const treePanel = s.panels.find((p) => p.kind === 'tree');
    if (treePanel?.kind !== 'tree') throw new Error('tree panel');
    const hits = treePanel.state.highlights.find((h) => h.style === 'found')?.ids.length ?? 0;
    // fib(8)..fib(4) each find their second child already memoised; fib(3)'s second child is a base case.
    expect(hits).toBe(8 - 3);
    const gridPanel = s.panels.find((p) => p.kind === 'grid');
    if (gridPanel?.kind !== 'grid') throw new Error('grid panel');
    expect(gridPanel.state.cells[0]?.slice(2)).toEqual(
      Array.from({ length: 7 }, (_, i) => refFib(i + 2)),
    );
  });
});

describe('House robber', () => {
  it('matches the reference and marks a valid non-adjacent set with that total', () => {
    fc.assert(
      fc.property(values, (houses) => {
        const s = lastGrid(houseRobber.run({ values: houses }));
        const r = result(s);
        expect(r.total).toBe(refRob(houses));
        const picked = r.houses as number[];
        expect(picked.every((i, k) => k === 0 || i - (picked[k - 1] ?? 0) >= 2)).toBe(true);
        expect(picked.reduce((sum, i) => sum + (houses[i] ?? 0), 0)).toBe(refRob(houses));
        expect(s.path).toEqual(picked.map((i) => [0, i]));
      }),
      { numRuns: 100 },
    );
  });
});

describe('Coin change', () => {
  it('counts ways like the reference, with one table row per coin', () => {
    fc.assert(
      fc.property(coinsAndAmount, ({ coins, amount }) => {
        const s = lastGrid(coinChangeWays.run({ coins, amount }));
        expect(result(s).ways).toBe(refWays(coins, amount));
        expect(s.rows).toBe(coins.length + 1);
        expect(s.cells[coins.length]?.[amount]).toBe(refWays(coins, amount));
      }),
      { numRuns: 100 },
    );
  });

  it('finds the fewest coins like the reference and the picked coins sum to the amount', () => {
    fc.assert(
      fc.property(coinsAndAmount, ({ coins, amount }) => {
        const s = lastGrid(coinChangeMin.run({ coins, amount }));
        const r = result(s);
        const ref = refMinCoins(coins, amount);
        expect(r.coins).toBe(ref);
        if (ref >= 0) {
          const picked = r.picked as number[];
          expect(picked).toHaveLength(ref);
          expect(picked.reduce((a, b) => a + b, 0)).toBe(amount);
          expect(picked.every((c) => coins.includes(c))).toBe(true);
          expect(s.path).toHaveLength(ref);
        } else {
          expect(s.highlights.find((h) => h.style === 'error')?.cells).toEqual([[0, amount]]);
        }
      }),
      { numRuns: 100 },
    );
    expect(result(lastGrid(coinChangeMin.run({ coins: [4, 6], amount: 7 }))).coins).toBe(-1);
  });
});

describe('Longest increasing subsequence', () => {
  it('O(n²) matches the reference and reconstructs an increasing subsequence of that length', () => {
    fc.assert(
      fc.property(values, (a) => {
        const s = lastGrid(lisQuadratic.run({ values: a }));
        const r = result(s);
        expect(r.length).toBe(refLis(a));
        const sub = r.subsequence as number[];
        expect(sub).toHaveLength(refLis(a));
        expect(isIncreasing(sub)).toBe(true);
        expect(isSubsequence(sub, a)).toBe(true);
        expect(s.path).toHaveLength(sub.length);
      }),
      { numRuns: 100 },
    );
  });

  it('patience matches the reference and keeps the tails row strictly increasing', () => {
    fc.assert(
      fc.property(values, (a) => {
        const trace = lisPatience.run({ values: a });
        const s = lastGrid(trace);
        expect(result(s).length).toBe(refLis(a));
        for (const snap of trace.snapshots) {
          const tails = (snap.cells[1] ?? []).filter((c): c is number => typeof c === 'number');
          expect(isIncreasing(tails)).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe('registry, lines, and determinism', () => {
  it('lists ten dp algorithms with executable line references and deterministic traces', () => {
    const group = registry.byCategory().find((g) => g.category === 'dp');
    expect(group?.algorithms.map((a) => a.id)).toEqual(dpAlgorithms.map((a) => a.id));
    for (const meta of dpAlgorithms as AlgorithmMeta[]) {
      for (let seed = 1; seed <= 5; seed++) {
        const input = meta.generateInput(seed);
        const a = meta.run(input);
        expectValidLineReferences(meta, a);
        expect(meta.run(input)).toEqual(a);
      }
    }
    expectValidLineReferences(fibTabulation, fibTabulation.run({ n: 0 }));
    expectValidLineReferences(fibSpaceOptimized, fibSpaceOptimized.run({ n: 1 }));
    expectValidLineReferences(climbingStairs, climbingStairs.run({ n: 0 }));
    expectValidLineReferences(houseRobber, houseRobber.run({ values: [5] }));
    expectValidLineReferences(lisQuadratic, lisQuadratic.run({ values: [3] }));
  });
});

/** No pointer or transient highlight may survive the final step. */
function expectClean(s: {
  pointers: Record<string, unknown>;
  highlights: { style: string; cells?: unknown[]; ids?: unknown[] }[];
}) {
  expect(s.pointers).toEqual({});
  for (const style of ['compare', 'active', 'swap']) {
    const h = s.highlights.find((x) => x.style === style);
    expect(h?.cells ?? h?.ids ?? []).toEqual([]);
  }
}

describe('Review follow-ups', () => {
  it('every trace ends clean, at generated sizes and at the schema maxima', () => {
    const maxima: Record<string, unknown> = {
      'fibonacci-recursive': { n: 7 },
      'fibonacci-memoization': { n: 12 },
      'fibonacci-tabulation': { n: 20 },
      'fibonacci-space-optimized': { n: 20 },
      'climbing-stairs': { n: 20 },
      'house-robber': { values: Array.from({ length: 14 }, (_, i) => 30 - i) },
      'coin-change-ways': { coins: [1, 2, 3, 4], amount: 20 },
      'coin-change-min': { coins: [1, 2, 3, 4], amount: 20 },
      'lis-quadratic': { values: Array.from({ length: 12 }, (_, i) => (i * 7) % 13) },
      'lis-patience': { values: Array.from({ length: 14 }, (_, i) => (i * 5) % 11) },
    };
    for (const meta of dpAlgorithms as AlgorithmMeta[]) {
      const max = maxima[meta.id];
      for (const input of [meta.generateInput(1), meta.generateInput(2), ...(max ? [max] : [])]) {
        const trace = meta.run(input);
        const final = trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
        if (trace.structure === 'composite') {
          for (const panel of (final as CompositeSnapshot).panels) expectClean(panel.state);
        } else expectClean(final as GridSnapshot);
        expect(trace.snapshots.length).toBeLessThan(1500);
      }
    }
  });

  it('naive Fibonacci marks exactly the subproblems solved more than once', () => {
    const s = lastComposite(fibRecursive.run({ n: 7 }));
    const grid = s.panels.find((p) => p.kind === 'grid');
    if (grid?.kind !== 'grid') throw new Error('grid');
    const marked =
      grid.state.highlights.find((h) => h.style === 'error')?.cells.map(([, c]) => c) ?? [];
    const repeated = (grid.state.cells[0] ?? []).flatMap((v, k) => (Number(v) > 1 ? [k] : []));
    expect(marked).toEqual(repeated);
    expect(repeated).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('coin change traces the chain of amounts and fills every row like the reference', () => {
    const s = lastGrid(coinChangeMin.run({ coins: [1, 3, 4], amount: 6 }));
    expect(s.path).toEqual([
      [1, 6],
      [1, 3],
    ]);
    expect(result(s).picked).toEqual([3, 3]);
    const coins = [2, 5, 3];
    const w = lastGrid(coinChangeWays.run({ coins, amount: 9 }));
    const ordered = cleanCoins(coins);
    const ways: number[] = Array.from({ length: 10 }, (_, a) => (a === 0 ? 1 : 0));
    expect(w.cells[0]).toEqual(ways);
    ordered.forEach((c, k) => {
      for (let a = c; a <= 9; a++) ways[a] = (ways[a] ?? 0) + (ways[a - c] ?? 0);
      expect(w.cells[k + 1]).toEqual([...ways]);
      expect(w.rowLabels?.[k + 1]).toBe(`+${c}`);
    });
    const sorted = w.highlights.find((h) => h.style === 'sorted')?.cells ?? [];
    expect(sorted).toHaveLength(4 * 10);
  });

  it('patience LIS ends with the reference tails row and consistent pointers', () => {
    fc.assert(
      fc.property(values, (a) => {
        const trace = lisPatience.run({ values: a });
        const tails: number[] = [];
        for (const x of a) {
          let lo = 0;
          let hi = tails.length;
          while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if ((tails[mid] ?? 0) < x) lo = mid + 1;
            else hi = mid;
          }
          tails[lo] = x;
        }
        const s = lastGrid(trace);
        expect((s.cells[1] ?? []).slice(0, tails.length)).toEqual(tails);
        for (const snap of trace.snapshots) {
          const lo = snap.pointers.lo;
          const hi = snap.pointers.hi;
          if (lo && hi) expect(lo[1]).toBeLessThanOrEqual(hi[1]);
        }
      }),
      { numRuns: 50 },
    );
  });

  it('narrates the trivial sizes without dangling references', () => {
    const say = (trace: { events: { message?: string }[] }) =>
      trace.events.map((e) => e.message ?? '').join('\n');
    expect(say(houseRobber.run({ values: [5] }))).not.toContain('best[-');
    expect(say(fibRecursive.run({ n: 1 }))).toContain('1 call.');
    expect(say(fibMemo.run({ n: 0 }))).toContain('one call');
    expect(say(fibTabulation.run({ n: 0 }))).not.toContain('dp[1]');
    expect(say(climbingStairs.run({ n: 0 }))).not.toContain('step 1');
    expect(say(lisPatience.run({ values: [4] }))).toContain('1 pile,');
  });
});
