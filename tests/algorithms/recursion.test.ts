import { describe, expect, it } from 'vitest';
import { partitionEqualSubset } from '@/algorithms/recursion/partition';
import { recursionTree } from '@/algorithms/recursion/recursionTree';
import { subsetSumBacktracking } from '@/algorithms/recursion/subsetSum';
import { searchCost } from '@/algorithms/recursion/subsetInput';
import type { Trace } from '@/engine/trace';
import { reachable } from '@/engine/reducers/tree';
import { expectValidLineReferences } from './harness';

const lastOf = <K extends 'tree' | 'array' | 'grid'>(trace: Trace<K>) =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const auxOf = (state: unknown): Record<string, unknown> => (state ?? {}) as Record<string, unknown>;

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

describe('Recursion tree and call stack', () => {
  it('computes what iteration computes, for all three functions', () => {
    const fib = (n: number): number => {
      let [a, b] = [0, 1];
      for (let i = 0; i < n; i++) [a, b] = [b, a + b];
      return a;
    };
    const factorial = (n: number): number => {
      let total = 1;
      for (let i = 2; i <= n; i++) total *= i;
      return total;
    };
    for (let n = 0; n <= 8; n++) {
      const answer = (fn: string): unknown =>
        auxOf(lastOf(recursionTree.run({ fn, n })).auxiliary.calls?.state).answer;
      expect(answer('fibonacci'), `fib(${String(n)})`).toBe(fib(n));
      expect(answer('factorial'), `${String(n)}!`).toBe(factorial(n));
      expect(answer('power'), `2^${String(n)}`).toBe(2 ** n);
    }
  });

  it('makes exactly the calls each recurrence makes, and no more', () => {
    // fib(n) costs 2·F(n+1) − 1 calls; factorial n costs n; halving n costs ⌊log2 n⌋ + 2,
    // since the chain runs down through 1 to the base case at 0.
    const fibCalls = (n: number): number => {
      if (n <= 1) return 1;
      return 1 + fibCalls(n - 1) + fibCalls(n - 2);
    };
    for (let n = 2; n <= 7; n++) {
      const calls = (fn: string): number =>
        Number(auxOf(lastOf(recursionTree.run({ fn, n })).auxiliary.calls?.state).calls);
      expect(calls('fibonacci'), `fib(${String(n)})`).toBe(fibCalls(n));
      expect(calls('factorial')).toBe(n);
      expect(calls('power')).toBe(Math.floor(Math.log2(n)) + 2);
    }
  });

  it('draws one node per call and never loses one', () => {
    for (const fn of ['fibonacci', 'factorial', 'power']) {
      const trace = recursionTree.run({ fn, n: 6 });
      const snapshot = lastOf(trace);
      const state = auxOf(snapshot.auxiliary.calls?.state);
      expect(Object.keys(snapshot.nodes).length, fn).toBe(Number(state.calls));
      expect(reachable(snapshot).length, fn).toBe(Number(state.calls));
      expect(Number(state.returns)).toBe(Number(state.calls));
    }
  });

  it('never holds more on the stack than the tree is deep', () => {
    for (const fn of ['fibonacci', 'factorial', 'power']) {
      const trace = recursionTree.run({ fn, n: 6 });
      const snapshot = lastOf(trace);
      const depth = (id: string | null): number => {
        const node = id === null ? undefined : snapshot.nodes[id];
        if (!node || id === null) return 0;
        return 1 + Math.max(depth(node.left), depth(node.right));
      };
      const deepest = Number(auxOf(snapshot.auxiliary.calls?.state)['deepest stack']);
      expect(deepest, fn).toBe(depth(snapshot.root));
      // And the stack is empty at the end: every call that went on came back off.
      expect(snapshot.auxiliary['call stack']?.state).toEqual([]);
    }
  });

  it('generates a Fibonacci run that recomputes a subtree', () => {
    // The whole reason the page pairs the tree with the stack is that the tree repeats itself.
    // fib(4) or smaller does it barely; a chain function cannot do it at all.
    for (const seed of SEEDS) {
      const input = recursionTree.generateInput(seed);
      if (input.fn !== 'fibonacci') continue;
      const state = auxOf(lastOf(recursionTree.run(input)).auxiliary.calls?.state);
      expect(Number(state.calls), `seed ${String(seed)}`).toBeGreaterThan(
        Number(state['distinct arguments']) + 3,
      );
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const fn of ['fibonacci', 'factorial', 'power']) {
      const a = recursionTree.run({ fn, n: 5 });
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(recursionTree.run({ fn, n: 5 }).events));
      expectValidLineReferences(recursionTree, a);
    }
  });
});

/** Every one of the 2^n subsets, summed. Slow and obviously right. */
function anySubsetSums(values: readonly number[], target: number): boolean {
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) if ((mask >> i) & 1) sum += values[i] ?? 0;
    if (sum === target) return true;
  }
  return false;
}

describe('Subset sum by backtracking', () => {
  it('agrees with enumerating all 2^n subsets', () => {
    for (const seed of SEEDS) {
      const input = subsetSumBacktracking.generateInput(seed);
      const state = auxOf(lastOf(subsetSumBacktracking.run(input)).auxiliary.result?.state);
      expect(state.found, `seed ${String(seed)}: ${JSON.stringify(input)}`).toBe(
        anySubsetSums(input.values, input.target),
      );
    }
  });

  it('reports a subset that really adds up, drawn from the values it has', () => {
    for (const seed of SEEDS) {
      const input = subsetSumBacktracking.generateInput(seed);
      const state = auxOf(lastOf(subsetSumBacktracking.run(input)).auxiliary.result?.state);
      if (state.found !== true) continue;
      const parts = String(state.subset)
        .split(' + ')
        .map((part) => Number(part));
      expect(
        parts.reduce((a, b) => a + b, 0),
        `seed ${String(seed)}`,
      ).toBe(input.target);
      const pool = [...input.values];
      for (const part of parts) {
        const at = pool.indexOf(part);
        expect(at, `${String(part)} is not among the values`).toBeGreaterThanOrEqual(0);
        pool.splice(at, 1);
      }
    }
  });

  it('cuts branches rather than walking the whole tree', () => {
    // Without the two tests the walk visits every one of the 2^n partial subsets. A page that
    // never cuts one has nothing to say about pruning, which is its subject.
    for (const seed of SEEDS) {
      const input = subsetSumBacktracking.generateInput(seed);
      const state = auxOf(lastOf(subsetSumBacktracking.run(input)).auxiliary.result?.state);
      expect(Number(state['branches cut']), `seed ${String(seed)}`).toBeGreaterThan(0);
      expect(Number(state['partial subsets tried'])).toBeLessThan(2 ** input.values.length);
    }
  });

  it('reaches both answers across its seeds', () => {
    const outcomes = new Set(
      SEEDS.map(
        (seed) =>
          auxOf(
            lastOf(subsetSumBacktracking.run(subsetSumBacktracking.generateInput(seed))).auxiliary
              .result?.state,
          ).found,
      ),
    );
    expect(outcomes).toEqual(new Set([true, false]));
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = subsetSumBacktracking.generateInput(seed);
      const a = subsetSumBacktracking.run(input);
      expect(JSON.stringify(a.events)).toBe(
        JSON.stringify(subsetSumBacktracking.run(input).events),
      );
      expectValidLineReferences(subsetSumBacktracking, a);
    }
  });
});

describe('Equal partition by table', () => {
  it('agrees with enumerating all 2^n subsets', () => {
    for (const seed of SEEDS) {
      const input = partitionEqualSubset.generateInput(seed);
      const total = input.values.reduce((a, b) => a + b, 0);
      const expected = total % 2 === 0 && anySubsetSums(input.values, total / 2);
      const state = auxOf(lastOf(partitionEqualSubset.run(input)).auxiliary.result?.state);
      expect(state['can split'], `seed ${String(seed)}: ${JSON.stringify(input.values)}`).toBe(
        expected,
      );
    }
  });

  it('fills every cell of the table exactly once, and none at all when the total is odd', () => {
    for (const seed of SEEDS) {
      const input = partitionEqualSubset.generateInput(seed);
      const total = input.values.reduce((a, b) => a + b, 0);
      const state = auxOf(lastOf(partitionEqualSubset.run(input)).auxiliary.result?.state);
      const expected = total % 2 === 0 ? input.values.length * (total / 2) : 0;
      expect(Number(state['cells filled']), `seed ${String(seed)}`).toBe(expected);
    }
  });

  it('quotes the backtracking cost the other page would pay on the same values', () => {
    for (const seed of SEEDS) {
      const input = partitionEqualSubset.generateInput(seed);
      const total = input.values.reduce((a, b) => a + b, 0);
      if (total % 2 !== 0) continue;
      const state = auxOf(lastOf(partitionEqualSubset.run(input)).auxiliary.result?.state);
      expect(Number(state['backtracking nodes']), `seed ${String(seed)}`).toBe(
        searchCost(input.values, total / 2).nodes,
      );
    }
  });

  it('reaches both answers, and an odd total, across its seeds', () => {
    const answers = new Set<unknown>();
    let odd = 0;
    for (const seed of SEEDS) {
      const input = partitionEqualSubset.generateInput(seed);
      if (input.values.reduce((a, b) => a + b, 0) % 2 !== 0) odd++;
      answers.add(
        auxOf(lastOf(partitionEqualSubset.run(input)).auxiliary.result?.state)['can split'],
      );
    }
    expect(answers).toEqual(new Set([true, false]));
    expect(odd).toBeGreaterThan(0);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = partitionEqualSubset.generateInput(seed);
      const a = partitionEqualSubset.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(partitionEqualSubset.run(input).events));
      expectValidLineReferences(partitionEqualSubset, a);
    }
  });
});
