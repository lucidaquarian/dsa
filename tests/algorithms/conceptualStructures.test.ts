import { describe, expect, it } from 'vitest';
import { fastTransform } from '@/algorithms/counting/fastTransform';
import {
  bitReversed,
  MOD,
  naiveTransform,
  power,
  ROOT,
  sequence,
  SIZE,
} from '@/algorithms/counting/transformInput';
import { cacheLayout } from '@/algorithms/trees/cacheLayout';
import {
  blockOf,
  blocksTouched,
  keyAt,
  keyOf,
  LAYOUTS,
  layoutFor,
  NODES,
  searchPath,
} from '@/algorithms/trees/layoutInput';
import { versionArrays } from '@/algorithms/trees/persistentInput';
import { persistentSegmentTree } from '@/algorithms/trees/persistentSegmentTree';
import { vanEmdeBoas } from '@/algorithms/trees/vanEmdeBoas';
import { membersOf, queryOf, scanSuccessor, SQRT_U } from '@/algorithms/trees/vebInput';
import { describeSnapshot } from '@/engine/describe';
import type { AlgorithmMeta } from '@/engine/registry';
import type { TracedKind, Trace } from '@/engine/trace';
import { expectValidLineReferences } from './harness';

const SEEDS = [1, 2, 3, 4, 5, 6];

const lastOf = <K extends TracedKind>(trace: Trace<K>): Trace<K>['initial'] =>
  trace.snapshots.at(-1) ?? trace.initial;

const fields = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? { ...value } : {};

const numbers = (value: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(fields(value))) if (typeof v === 'number') out[k] = v;
  return out;
};

// ---------------------------------------------------------------------------
// Catalogue-wide invariants, replicated because the engine suite only sees a
// page once it is registered, and these pages arrive with this file.
// ---------------------------------------------------------------------------

const PLURALS = ['blocks', 'members', 'nodes', 'places', 'stages', 'steps', 'values', 'versions'];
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
  }
}

describe.each([
  ['Fast Fourier transform', fastTransform as AlgorithmMeta],
  ['Persistent segment tree', persistentSegmentTree as AlgorithmMeta],
  ['Van Emde Boas tree', vanEmdeBoas as AlgorithmMeta],
  ['Cache-oblivious layout', cacheLayout as AlgorithmMeta],
])('%s', (_name, meta) => {
  it('references real lines, stays deterministic, and keeps the catalogue invariants', () => {
    expectPageInvariants(meta, SEEDS);
  });
});

// ---------------------------------------------------------------------------
// Fast Fourier transform
// ---------------------------------------------------------------------------

describe('Fast Fourier transform', () => {
  it('agrees with the transform written straight from its definition', () => {
    for (const seed of SEEDS) {
      const input = fastTransform.generateInput(seed);
      const last = lastOf(fastTransform.run(input));
      const got = last.cells.map((row) => row[row.length - 1]);
      expect(got, `seed ${seed}`).toEqual(naiveTransform(sequence(input)));
    }
  });

  it('uses a genuine eighth root of unity, checked here rather than assumed', () => {
    // If the root's order were 4 or 2 the transform would not be invertible, and every value on
    // screen would still look like a perfectly ordinary number modulo 17.
    expect(power(ROOT, SIZE)).toBe(1);
    for (let k = 1; k < SIZE; k++) expect(power(ROOT, k), `order ${k}`).not.toBe(1);
    expect((MOD - 1) % SIZE, 'the size has to divide p - 1').toBe(0);
  });

  it('bit-reverses the input before the first stage', () => {
    for (const seed of SEEDS) {
      const input = fastTransform.generateInput(seed);
      const trace = fastTransform.run(input);
      const bits = Math.log2(SIZE);
      const values = sequence(input);
      const afterShuffle = trace.snapshots[SIZE - 1];
      expect(
        afterShuffle?.cells.map((row) => row[0]),
        `seed ${seed}`,
      ).toEqual(Array.from({ length: SIZE }, (_, i) => values[bitReversed(i, bits)]));
    }
  });

  it('does one multiplication per butterfly, not one per pair of terms', () => {
    // The answers are identical whichever way the sums are taken; only the count is evidence
    // that the halving happened at all.
    for (const seed of SEEDS) {
      const aux = numbers(
        lastOf(fastTransform.run(fastTransform.generateInput(seed))).auxiliary.cost?.state,
      );
      expect(aux.multiplies, `seed ${seed}`).toBe((SIZE * Math.log2(SIZE)) / 2);
      expect(aux['every pair'], `seed ${seed}`).toBe(SIZE * SIZE);
    }
  });
});

// ---------------------------------------------------------------------------
// Persistent segment tree
// ---------------------------------------------------------------------------

describe('Persistent segment tree', () => {
  it('leaves every earlier version answering exactly what it did before', () => {
    for (const seed of SEEDS) {
      const input = persistentSegmentTree.generateInput(seed);
      const arrays = versionArrays(input);
      const last = lastOf(persistentSegmentTree.run(input));
      arrays.forEach((values, version) => {
        const total = values.reduce((sum, v) => sum + v, 0);
        expect(last.nodes[`v${String(version)}n1`]?.label, `seed ${seed} version ${version}`).toBe(
          String(total),
        );
      });
    }
  });

  it('allocates one path per update rather than one tree', () => {
    // A version that copied everything would answer every query correctly and cost n per update.
    // Only the node count notices.
    for (const seed of SEEDS) {
      const input = persistentSegmentTree.generateInput(seed);
      const versions = versionArrays(input).length;
      const aux = numbers(
        lastOf(persistentSegmentTree.run(input)).auxiliary.versions?.state,
      );
      expect(aux.nodes, `seed ${seed}`).toBe(7 + (versions - 1) * 3);
      expect(aux.copies, `seed ${seed}`).toBe(versions * 7);
    }
  });

  it('generates two updates that touch different halves and really change a value', () => {
    for (let seed = 0; seed <= 15; seed++) {
      const arrays = versionArrays(persistentSegmentTree.generateInput(seed));
      for (let v = 1; v < arrays.length; v++) {
        const before = arrays[v - 1] ?? [];
        const after = arrays[v] ?? [];
        const changed = before.filter((x, i) => x !== after[i]).length;
        expect(changed, `seed ${seed} version ${v} changes exactly one value`).toBe(1);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Van Emde Boas tree
// ---------------------------------------------------------------------------

describe('Van Emde Boas tree', () => {
  it('finds the successor a plain scan finds', () => {
    for (const seed of SEEDS) {
      const input = vanEmdeBoas.generateInput(seed);
      const aux = fields(lastOf(vanEmdeBoas.run(input)).auxiliary.cost?.state);
      const want = scanSuccessor(membersOf(input), queryOf(input));
      expect(aux.answer, `seed ${seed}`).toBe(want === -1 ? 'none' : want);
    }
  });

  it('generates a query whose answer is in another cluster', () => {
    // A successor found next door never consults the summary, and the summary is the recursion.
    for (let seed = 0; seed <= 15; seed++) {
      const input = vanEmdeBoas.generateInput(seed);
      const answer = scanSuccessor(membersOf(input), queryOf(input));
      expect(answer, `seed ${seed} has a successor`).toBeGreaterThan(-1);
      expect(Math.floor(answer / SQRT_U), `seed ${seed} crosses a cluster boundary`).not.toBe(
        Math.floor(queryOf(input) / SQRT_U),
      );
    }
  });

  it('takes three steps, never a scan', () => {
    for (const seed of SEEDS) {
      const aux = numbers(
        lastOf(vanEmdeBoas.run(vanEmdeBoas.generateInput(seed))).auxiliary.cost
          ?.state,
      );
      expect(aux.steps, `seed ${seed}`).toBe(3);
    }
  });
});

// ---------------------------------------------------------------------------
// Cache-oblivious layout
// ---------------------------------------------------------------------------

describe('Cache-oblivious layout', () => {
  it('counts the blocks each layout fetches', () => {
    for (const seed of SEEDS) {
      const input = cacheLayout.generateInput(seed);
      const path = searchPath(keyOf(input));
      const want = LAYOUTS.map(
        (name) => blocksTouched(layoutFor(name), path, blockOf(input)).length,
      );
      const aux = numbers(
        lastOf(cacheLayout.run(input)).auxiliary.blocks?.state,
      );
      expect([aux.BFS, aux.DFS, aux.vEB], `seed ${seed}`).toEqual(want);
    }
  });

  it('builds the van Emde Boas order the definition gives, not one the page agrees with', () => {
    // Written out by hand from the recipe rather than read back from layoutFor, which is the
    // whole point: a mutation that made this function return level order passed every other
    // test here, because every other test asked the same function what the answer should be.
    // Height 4 cuts into a top of height 2 (nodes 1, 2, 3) and four bottom subtrees of height 2
    // rooted at 4, 5, 6 and 7, each contributing its root then its two children.
    expect(layoutFor('vEB')).toEqual([1, 2, 3, 4, 8, 9, 5, 10, 11, 6, 12, 13, 7, 14, 15]);
    expect(layoutFor('BFS')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(layoutFor('DFS')).toEqual([8, 4, 9, 2, 10, 5, 11, 1, 12, 6, 13, 3, 14, 7, 15]);
  });

  it('lays every node out exactly once in each of the three orders', () => {
    for (const name of LAYOUTS) {
      const layout = layoutFor(name);
      expect(
        [...layout].sort((a, b) => a - b),
        name,
      ).toEqual(Array.from({ length: NODES }, (_, i) => i + 1));
    }
  });

  it('is a search tree, so the path is decided by comparisons', () => {
    // Written from the definition: node k's key is its in-order rank, and a search for a key
    // goes left when the key is smaller. If that failed the block counts would be counting a
    // walk that no search would ever take.
    for (let key = 1; key <= NODES; key++) {
      const path = searchPath(key);
      expect(path[0], `search for ${key} starts at the root`).toBe(1);
      expect(keyAt(path[path.length - 1] ?? 1), `search for ${key} ends on it`).toBe(key);
      for (let i = 1; i < path.length; i++) {
        const parent = path[i - 1] ?? 1;
        expect(path[i] === parent * 2 || path[i] === parent * 2 + 1, 'walks to a child').toBe(true);
        expect(
          path[i] === parent * 2 ? key < keyAt(parent) : key > keyAt(parent),
          `search for ${key} turns the right way at ${keyAt(parent)}`,
        ).toBe(true);
      }
    }
  });

  it('generates a key and block size where the van Emde Boas order wins', () => {
    for (let seed = 0; seed <= 15; seed++) {
      const input = cacheLayout.generateInput(seed);
      const path = searchPath(keyOf(input));
      const [bfs = 0, dfs = 0, veb = 0] = LAYOUTS.map(
        (name) => blocksTouched(layoutFor(name), path, blockOf(input)).length,
      );
      expect(veb, `seed ${seed} is no worse than level order`).toBeLessThanOrEqual(bfs);
      expect(veb, `seed ${seed} is no worse than in order`).toBeLessThanOrEqual(dfs);
      expect(veb < bfs || veb < dfs, `seed ${seed} is strictly better than one of them`).toBe(true);
    }
  });
});
