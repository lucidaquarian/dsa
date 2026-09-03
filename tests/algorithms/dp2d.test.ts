import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { editDistance } from '@/algorithms/dp/editDistance';
import { cleanNote, cleanString, items, trimNote } from '@/algorithms/dp/input2d';
import { knapsack1d } from '@/algorithms/dp/knapsack1d';
import { knapsack2d } from '@/algorithms/dp/knapsack2d';
import { lcs } from '@/algorithms/dp/lcs';
import { costGrid, minCostPath } from '@/algorithms/dp/minCostPath';
import { unboundedKnapsack } from '@/algorithms/dp/unboundedKnapsack';
import type { AlgorithmMeta } from '@/engine/registry';
import type { CompositeSnapshot, GridSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const lastGrid = (trace: Trace<'grid'>): GridSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const lastComposite = (trace: Trace<'composite'>): CompositeSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;
const result = (s: { auxiliary: Record<string, { state: unknown }> }) =>
  s.auxiliary.result?.state as Record<string, number | number[] | string | string[]>;

function refKnapsack(w: number[], v: number[], cap: number, unbounded: boolean): number {
  const dp = Array.from({ length: cap + 1 }, () => 0);
  for (let i = 0; i < w.length; i++) {
    const wi = w[i] ?? 0;
    const vi = v[i] ?? 0;
    if (unbounded)
      for (let c = wi; c <= cap; c++) dp[c] = Math.max(dp[c] ?? 0, (dp[c - wi] ?? 0) + vi);
    else for (let c = cap; c >= wi; c--) dp[c] = Math.max(dp[c] ?? 0, (dp[c - wi] ?? 0) + vi);
  }
  return dp[cap] ?? 0;
}

function refLcsLength(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, () =>
    Array.from({ length: b.length + 1 }, () => 0),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const row = dp[i];
      if (!row) continue;
      row[j] =
        a[i - 1] === b[j - 1]
          ? (dp[i - 1]?.[j - 1] ?? 0) + 1
          : Math.max(dp[i - 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0);
    }
  return dp[a.length]?.[b.length] ?? 0;
}

function refEdit(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const row = dp[i];
      if (!row) continue;
      row[j] =
        a[i - 1] === b[j - 1]
          ? (dp[i - 1]?.[j - 1] ?? 0)
          : 1 + Math.min(dp[i - 1]?.[j] ?? 0, dp[i]?.[j - 1] ?? 0, dp[i - 1]?.[j - 1] ?? 0);
    }
  return dp[a.length]?.[b.length] ?? 0;
}

function isSubsequence(sub: string, s: string): boolean {
  let k = 0;
  for (const ch of s) if (k < sub.length && sub[k] === ch) k++;
  return k === sub.length;
}

/** Applies an edit script (keep/replace/delete/insert ops) to `a` and returns the result. */
function applyScript(a: string, ops: string[]): string {
  const src = Array.from(a);
  let i = 0;
  let out = '';
  for (const op of ops) {
    if (op.startsWith('keep')) out += src[i++] ?? '';
    else if (op.startsWith('replace')) {
      out += op.slice(-1);
      i++;
    } else if (op.startsWith('delete')) i++;
    else out += op.slice(-1);
  }
  return out;
}

const knapsackInput = fc
  .tuple(
    fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 6 }),
    fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 1, maxLength: 6 }),
    fc.integer({ min: 1, max: 15 }),
  )
  .map(([weights, values, capacity]) => ({ weights, values, capacity }));
const word = fc.stringMatching(/^[abc]{0,8}$/);

describe('Knapsack', () => {
  it('2D and 1D 0/1 variants match the reference and the 2D reconstruction is feasible', () => {
    fc.assert(
      fc.property(knapsackInput, (input) => {
        const its = items(input);
        const ref = refKnapsack(
          its.map((i) => i.w),
          its.map((i) => i.v),
          input.capacity,
          false,
        );
        const s2 = lastGrid(knapsack2d.run(input));
        const r = result(s2);
        expect(r.value).toBe(ref);
        const chosen = r.items as number[];
        expect(new Set(chosen).size).toBe(chosen.length);
        expect(chosen.reduce((sum, i) => sum + (its[i - 1]?.w ?? 0), 0)).toBeLessThanOrEqual(
          input.capacity,
        );
        expect(chosen.reduce((sum, i) => sum + (its[i - 1]?.v ?? 0), 0)).toBe(ref);
        expect(s2.path).toHaveLength(its.length + 1);
        expect(result(lastGrid(knapsack1d.run(input))).value).toBe(ref);
      }),
      { numRuns: 100 },
    );
  });

  it('unbounded matches the reference and the packed items fit and reach the value', () => {
    fc.assert(
      fc.property(knapsackInput, (input) => {
        const its = items(input);
        const ref = refKnapsack(
          its.map((i) => i.w),
          its.map((i) => i.v),
          input.capacity,
          true,
        );
        const s = lastGrid(unboundedKnapsack.run(input));
        const r = result(s);
        expect(r.value).toBe(ref);
        const packed = r.items as number[];
        expect(packed.reduce((sum, i) => sum + (its[i - 1]?.w ?? 0), 0)).toBeLessThanOrEqual(
          input.capacity,
        );
        expect(packed.reduce((sum, i) => sum + (its[i - 1]?.v ?? 0), 0)).toBe(ref);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Minimum cost path', () => {
  it('equals a reference and the traced path is a monotone walk summing to the result', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 7 }),
        fc.integer({ min: 1, max: 8 }),
        fc.integer({ min: 1, max: 9999 }),
        (rows, cols, seed) => {
          const input = { rows, cols, seed };
          const grid = costGrid(input);
          const s = lastComposite(minCostPath.run(input));
          const dpPanel = s.panels[1];
          if (dpPanel?.kind !== 'grid') throw new Error('dp panel');
          const ref = grid.map((row) => row.slice());
          for (let r = 0; r < rows; r++)
            for (let c = 0; c < cols; c++) {
              if (r === 0 && c === 0) continue;
              const up = r > 0 ? (ref[r - 1]?.[c] ?? Infinity) : Infinity;
              const left = c > 0 ? (ref[r]?.[c - 1] ?? Infinity) : Infinity;
              const row = ref[r];
              if (row) row[c] = (row[c] ?? 0) + Math.min(up, left);
            }
          expect(result(s).cost).toBe(ref[rows - 1]?.[cols - 1]);
          const path = dpPanel.state.path;
          expect(path[0]).toEqual([0, 0]);
          expect(path[path.length - 1]).toEqual([rows - 1, cols - 1]);
          let sum = 0;
          for (const [k, [r, c]] of path.entries()) {
            sum += grid[r]?.[c] ?? 0;
            if (k > 0) {
              const [pr, pc] = path[k - 1] ?? [0, 0];
              expect(r - pr + (c - pc)).toBe(1);
            }
          }
          expect(sum).toBe(result(s).cost);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('LCS and edit distance', () => {
  it('LCS length equals a reference and the answer is a common subsequence', () => {
    fc.assert(
      fc.property(word, word, (a, b) => {
        const r = result(lastGrid(lcs.run({ a, b })));
        const out = r.lcs as string;
        expect(out.length).toBe(refLcsLength(a, b));
        expect(isSubsequence(out, a)).toBe(true);
        expect(isSubsequence(out, b)).toBe(true);
      }),
      { numRuns: 100 },
    );
    expect(result(lastGrid(lcs.run({ a: 'ABCBDAB', b: 'BDCABA' }))).length).toBe(4);
  });

  it('edit distance equals a reference and the script transforms a into b with that many edits', () => {
    fc.assert(
      fc.property(word, word, (a, b) => {
        const r = result(lastGrid(editDistance.run({ a, b })));
        expect(r.distance).toBe(refEdit(a, b));
        const script = r.script as string[];
        expect(applyScript(a, script)).toBe(b);
        expect(script.filter((op) => !op.startsWith('keep'))).toHaveLength(refEdit(a, b));
      }),
      { numRuns: 100 },
    );
    expect(result(lastGrid(editDistance.run({ a: 'kitten', b: 'sitting' }))).distance).toBe(3);
    expect(cleanString(' a b c d e f g h i ')).toBe('abcdefgh');
  });
});

describe('lines and determinism', () => {
  it('every 2D algorithm has executable line references and deterministic traces, including empty strings', () => {
    for (const meta of [
      knapsack2d,
      knapsack1d,
      unboundedKnapsack,
      minCostPath,
      lcs,
      editDistance,
    ] as AlgorithmMeta[]) {
      for (let seed = 1; seed <= 5; seed++) {
        const input = meta.generateInput(seed);
        const trace = meta.run(input);
        expectValidLineReferences(meta, trace);
        expect(meta.run(input)).toEqual(trace);
      }
    }
    expectValidLineReferences(lcs, lcs.run({ a: '', b: 'AB' }));
    expectValidLineReferences(editDistance, editDistance.run({ a: '', b: '' }));
    expectValidLineReferences(minCostPath, minCostPath.run({ rows: 1, cols: 1, seed: 1 }));
    expectValidLineReferences(
      knapsack2d,
      knapsack2d.run({ weights: [9], values: [5], capacity: 1 }),
    );
  });
});

describe('Review follow-ups', () => {
  it('the one-row knapsack shows the 1D array after each item, row by row', () => {
    fc.assert(
      fc.property(knapsackInput, (input) => {
        const its = items(input);
        const s = lastGrid(knapsack1d.run(input));
        const dp = Array.from({ length: input.capacity + 1 }, () => 0);
        expect(s.cells[0]).toEqual(dp);
        its.forEach((it, k) => {
          for (let c = input.capacity; c >= it.w; c--)
            dp[c] = Math.max(dp[c] ?? 0, (dp[c - it.w] ?? 0) + it.v);
          expect(s.cells[k + 1]).toEqual([...dp]);
        });
        expect(s.rowLabels?.slice(1)).toEqual(its.map((it) => `w${it.w} v${it.v}`));
      }),
      { numRuns: 100 },
    );
  });

  it('every 2D trace ends with no pointers or transient highlights', () => {
    for (const meta of [
      knapsack2d,
      knapsack1d,
      unboundedKnapsack,
      lcs,
      editDistance,
    ] as AlgorithmMeta[]) {
      for (let seed = 1; seed <= 5; seed++) {
        const trace = meta.run(meta.generateInput(seed));
        const s = (trace.snapshots[trace.snapshots.length - 1] ?? trace.initial) as GridSnapshot;
        expect(s.pointers).toEqual({});
        for (const style of ['compare', 'active']) {
          expect(s.highlights.find((h) => h.style === style)?.cells ?? []).toEqual([]);
        }
      }
    }
    const s = lastComposite(minCostPath.run({ rows: 3, cols: 4, seed: 9 }));
    for (const panel of s.panels) expect(panel.state.pointers).toEqual({});
  });

  it('narrates trimmed item lists, heavy items, and cleaned strings', () => {
    const say = (trace: { events: { message?: string }[] }) =>
      trace.events.map((e) => e.message ?? '').join('\n');
    expect(trimNote({ weights: [1, 2, 3], values: [4], capacity: 5 })).toContain(
      'only the first 1 pair is used',
    );
    expect(trimNote({ weights: [1], values: [4], capacity: 5 })).toBe('');
    expect(say(knapsack2d.run({ weights: [1, 2, 3], values: [4], capacity: 5 }))).toContain(
      'differ in length',
    );
    expect(say(knapsack1d.run({ weights: [12], values: [5], capacity: 10 }))).toContain(
      'heavier than the capacity',
    );
    expect(cleanNote('String a', 'a b', 'ab')).toContain('whitespace removed');
    expect(cleanNote('String a', 'abcdefghij', 'abcdefgh')).toContain('cut to 8 characters');
    expect(cleanNote('String a', 'ab', 'ab')).toBe('');
    expect(say(lcs.run({ a: 'a b', b: 'ab' }))).toContain('cleaned to "ab"');
  });
});
