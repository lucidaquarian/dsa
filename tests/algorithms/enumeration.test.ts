import { describe, expect, it } from 'vitest';
import { combinationsEnumeration } from '@/algorithms/enumeration/combinations';
import { permutationsEnumeration } from '@/algorithms/enumeration/permutations';
import { subsetsEnumeration } from '@/algorithms/enumeration/subsets';
import { layoutCalls } from '@/algorithms/enumeration/layout';
import type { GraphSnapshot, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const last = (trace: Trace<'graph'>): GraphSnapshot =>
  trace.snapshots[trace.snapshots.length - 1] ?? trace.initial;

const listed = (snapshot: GraphSnapshot, name: string): string[] =>
  (snapshot.auxiliary[name]?.state ?? []) as string[];

const SEEDS = Array.from({ length: 10 }, (_, i) => i + 1);

/** Every subset by bitmask — no recursion, so it cannot share a bug with the page. */
function allSubsets(values: readonly number[]): string[] {
  const out: string[] = [];
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    const picked = values.filter((_, i) => (mask >> i) & 1);
    out.push(picked.length === 0 ? '{ }' : `{${picked.join(', ')}}`);
  }
  return out;
}

/** Every arrangement, built by repeated insertion rather than by choosing at each place. */
function allPermutations(values: readonly number[]): string[][] {
  if (values.length === 0) return [[]];
  const out: string[][] = [];
  for (const rest of allPermutations(values.slice(1))) {
    for (let at = 0; at <= rest.length; at++) {
      out.push([...rest.slice(0, at), String(values[0] ?? 0), ...rest.slice(at)]);
    }
  }
  return out;
}

describe('the recursion tree layout', () => {
  it('puts every call below its parent and every leaf in its own column', () => {
    const nodes = [
      { id: 'a', label: 'a', depth: 0, parent: null, leaf: false },
      { id: 'b', label: 'b', depth: 1, parent: 'a', leaf: false },
      { id: 'c', label: 'c', depth: 1, parent: 'a', leaf: true },
      { id: 'd', label: 'd', depth: 2, parent: 'b', leaf: true },
      { id: 'e', label: 'e', depth: 2, parent: 'b', leaf: true },
    ];
    const pos = layoutCalls(nodes);
    const y = (id: string) => pos.get(id)?.y ?? 0;
    const x = (id: string) => pos.get(id)?.x ?? 0;
    expect(y('a')).toBeLessThan(y('b'));
    expect(y('b')).toBeLessThan(y('d'));
    // A parent sits over the middle of its children, so edges never cross.
    expect(x('b')).toBeCloseTo((x('d') + x('e')) / 2, 6);
    expect(x('a')).toBeCloseTo((x('b') + x('c')) / 2, 6);
    expect(new Set([x('c'), x('d'), x('e')]).size).toBe(3);
    for (const { id } of nodes) {
      expect(x(id)).toBeGreaterThanOrEqual(0);
      expect(x(id)).toBeLessThanOrEqual(1);
      expect(y(id)).toBeGreaterThanOrEqual(0);
      expect(y(id)).toBeLessThanOrEqual(1);
    }
  });
});

describe('All subsets', () => {
  it('lists every subset once, against a bitmask enumeration', () => {
    for (const seed of SEEDS) {
      const input = subsetsEnumeration.generateInput(seed);
      const found = listed(last(subsetsEnumeration.run(input)), 'subsets');
      expect(found.length, `seed ${String(seed)}`).toBe(2 ** input.values.length);
      expect(new Set(found)).toEqual(new Set(allSubsets(input.values)));
      expect(new Set(found).size).toBe(found.length);
    }
  });

  it('draws one node per call, in a tree with no loose ends', () => {
    for (const seed of SEEDS) {
      const input = subsetsEnumeration.generateInput(seed);
      const snapshot = last(subsetsEnumeration.run(input));
      const nodes = Object.keys(snapshot.nodes).length;
      // A binary tree of n levels: 2^(n+1) − 1 calls, one edge less than that.
      expect(nodes, `seed ${String(seed)}`).toBe(2 ** (input.values.length + 1) - 1);
      expect(Object.keys(snapshot.edges).length).toBe(nodes - 1);
    }
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = subsetsEnumeration.generateInput(seed);
      const a = subsetsEnumeration.run(input);
      expect(JSON.stringify(a.events)).toBe(JSON.stringify(subsetsEnumeration.run(input).events));
      expectValidLineReferences(subsetsEnumeration, a);
    }
  });
});

describe('All permutations', () => {
  it('lists every arrangement once, against an insertion-based enumeration', () => {
    for (const seed of SEEDS) {
      const input = permutationsEnumeration.generateInput(seed);
      const found = listed(last(permutationsEnumeration.run(input)), 'orders');
      const expected = allPermutations(input.values).map((p) => p.join(' '));
      expect(found.length, `seed ${String(seed)}`).toBe(expected.length);
      expect(new Set(found)).toEqual(new Set(expected));
      expect(new Set(found).size).toBe(found.length);
    }
  });

  it('uses each value exactly once in every arrangement', () => {
    for (const seed of SEEDS) {
      const input = permutationsEnumeration.generateInput(seed);
      const wanted = [...input.values].sort((a, b) => a - b).join(' ');
      for (const order of listed(last(permutationsEnumeration.run(input)), 'orders')) {
        const parts = order
          .split(' ')
          .map((part) => Number(part))
          .sort((a, b) => a - b);
        expect(parts.join(' '), `seed ${String(seed)}: ${order}`).toBe(wanted);
      }
    }
  });

  it('narrows by one branch at every level', () => {
    // The factorial comes from the falling branching factor and nothing else, so the tree has
    // n at the first level, n−1 below each of those, and so on.
    const input = { values: [4, 7, 2] };
    const snapshot = last(permutationsEnumeration.run(input));
    const children = new Map<string, number>();
    for (const edge of Object.values(snapshot.edges))
      children.set(edge.from, (children.get(edge.from) ?? 0) + 1);
    const counts = [...children.values()].sort((a, b) => b - a);
    expect(counts.filter((c) => c === 3).length).toBe(1);
    expect(counts.filter((c) => c === 2).length).toBe(3);
    expect(Object.keys(snapshot.nodes).length).toBe(1 + 3 + 6 + 6);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = permutationsEnumeration.generateInput(seed);
      const a = permutationsEnumeration.run(input);
      expect(JSON.stringify(a.events)).toBe(
        JSON.stringify(permutationsEnumeration.run(input).events),
      );
      expectValidLineReferences(permutationsEnumeration, a);
    }
  });
});

/** Every k-sized selection, by filtering the bitmask enumeration. */
function allCombinations(values: readonly number[], k: number): string[] {
  const out: string[] = [];
  for (let mask = 0; mask < 2 ** values.length; mask++) {
    const picked = values.filter((_, i) => (mask >> i) & 1);
    if (picked.length === k) out.push(`{${picked.join(', ')}}`);
  }
  return out;
}

describe('All combinations', () => {
  it('lists every combination once, against a bitmask enumeration', () => {
    for (const seed of SEEDS) {
      const input = combinationsEnumeration.generateInput(seed);
      const found = listed(last(combinationsEnumeration.run(input)), 'combinations');
      expect(new Set(found), `seed ${String(seed)}`).toEqual(
        new Set(allCombinations(input.values, input.k)),
      );
      expect(new Set(found).size).toBe(found.length);
    }
  });

  it('makes fewer calls than the same walk without the cut-off', () => {
    // The one prune on this page abandons a start that leaves too few values to finish. It
    // changes no answer, only the call count, so the count is what has to be asserted.
    const unpruned = (values: readonly number[], k: number): number => {
      let calls = 0;
      const go = (start: number, chosen: number): void => {
        calls++;
        if (chosen === k) return;
        for (let i = start; i < values.length; i++) go(i + 1, chosen + 1);
      };
      go(0, 0);
      return calls;
    };
    for (const seed of SEEDS) {
      const input = combinationsEnumeration.generateInput(seed);
      const nodes = Object.keys(last(combinationsEnumeration.run(input)).nodes).length;
      expect(nodes, `seed ${String(seed)}`).toBeLessThan(unpruned(input.values, input.k));
    }
  });

  it('keeps every combination in increasing order, so none is reached twice', () => {
    for (const seed of SEEDS) {
      const input = combinationsEnumeration.generateInput(seed);
      for (const found of listed(last(combinationsEnumeration.run(input)), 'combinations')) {
        const parts = found
          .replace('{', '')
          .replace('}', '')
          .split(', ')
          .map((part) => Number(part));
        for (let i = 1; i < parts.length; i++)
          expect(parts[i], `seed ${String(seed)}: ${found}`).toBeGreaterThan(parts[i - 1] ?? 0);
      }
    }
  });

  it('handles k of one and k equal to the whole list', () => {
    const values = [2, 4, 6];
    const one = listed(last(combinationsEnumeration.run({ values, k: 1 })), 'combinations');
    expect(one).toEqual(['{2}', '{4}', '{6}']);
    const all = listed(last(combinationsEnumeration.run({ values, k: 3 })), 'combinations');
    expect(all).toEqual(['{2, 4, 6}']);
  });

  it('is deterministic and refers only to real source lines', () => {
    for (const seed of [1, 2, 3]) {
      const input = combinationsEnumeration.generateInput(seed);
      const a = combinationsEnumeration.run(input);
      expect(JSON.stringify(a.events)).toBe(
        JSON.stringify(combinationsEnumeration.run(input).events),
      );
      expectValidLineReferences(combinationsEnumeration, a);
    }
  });
});
